import { createHash, randomBytes } from "node:crypto";
import type { EntityManager } from "typeorm";
import { database } from "../db/database.js";
import { checkPassword, hashPassword, normalizeEmail, registrationFields, validPassword } from "../domain/userCredentials.js";
import { ApiError, validationError } from "../http/errors.js";
import * as sessions from "../repositories/authRepository.js";
import { findCredentials, insertUser } from "../repositories/userRepository.js";

const loginWindowMs = 10 * 60 * 1000;
export const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const loginFailure = () => new ApiError("UNAUTHORIZED", "Неверный email или пароль");
const loginBlocked = () => new ApiError("LOGIN_BLOCKED", "Слишком много попыток. Повторите вход позже");

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

async function issueSession(db: EntityManager, userId: string, now: Date) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + sessionLifetimeMs);
  await sessions.insertSession(db, digest(token), userId, now, expiresAt);
  return { token, expiresAt };
}

export async function register(body: unknown, now = new Date()) {
  const validated = registrationFields(body);
  if (!validated.ok) throw validationError(validated.fields);
  const { fullName, email, password } = validated;
  const passwordHash = await hashPassword(password);
  return database.transaction(async (client) => {
    const userId = await insertUser(client, fullName, email, passwordHash);
    if (!userId) throw validationError({ email: "Этот email уже зарегистрирован" });
    return issueSession(client, userId, now);
  });
}

export async function login(body: unknown, clock = () => new Date()) {
  const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const email = normalizeEmail(input.email);
  if (!email) throw loginFailure();
  const key = digest(email);
  const result = await database.transaction(async (client) => {
    const record = await sessions.lockAttempts(client, key, clock());
    const now = clock();
    if (record.blockedUntil && record.blockedUntil > now) return { ok: false as const, blocked: true };
    const user = await findCredentials(client, email);
    const password = validPassword(input.password) ? input.password : null;
    if (password && await (user ? user.checkPassword(password) : checkPassword(password, null)) && user) {
      await sessions.clearAttempts(client, key);
      return { ok: true as const, session: await issueSession(client, user.id, now) };
    }
    const sameWindow = !record.blockedUntil && now.getTime() - record.windowStart.getTime() < loginWindowMs;
    const failures = (sameWindow ? record.failures : 0) + 1;
    const blockedUntil = failures >= 5 ? new Date(now.getTime() + loginWindowMs) : null;
    await sessions.saveFailure(client, key, sameWindow ? record.windowStart : now, failures, blockedUntil);
    return { ok: false as const, blocked: blockedUntil !== null };
  });
  if (!result.ok) throw result.blocked ? loginBlocked() : loginFailure();
  return result.session;
}

const validToken = (token: string | undefined): token is string => !!token && /^[A-Za-z0-9_-]{43}$/.test(token);

export async function sessionUser(token: string | undefined) {
  return validToken(token) ? sessions.findSessionUser(database.manager, digest(token)) : null;
}

export async function logout(token: string | undefined) {
  if (validToken(token)) await sessions.deleteSession(database.manager, digest(token));
}
