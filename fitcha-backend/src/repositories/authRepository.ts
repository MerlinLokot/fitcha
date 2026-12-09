import type { EntityManager } from "typeorm";
import { LoginAttempt, UserSession } from "../models/auth.js";

export async function insertSession(db: EntityManager, tokenHash: Buffer, userId: string, createdAt: Date, expiresAt: Date) {
  await db.insert(UserSession, { tokenHash, userId, createdAt, expiresAt });
}

export async function findSessionUser(db: EntityManager, tokenHash: Buffer) {
  const session = await db.createQueryBuilder(UserSession, "session")
    .innerJoinAndSelect("session.user", "account")
    .where("session.tokenHash = :tokenHash AND session.expiresAt > now()", { tokenHash })
    .getOne();
  return session?.user.toProfile() ?? null;
}

export async function deleteSession(db: EntityManager, tokenHash: Buffer) {
  await db.delete(UserSession, { tokenHash });
}

export async function lockAttempts(db: EntityManager, emailKey: Buffer, windowStart: Date) {
  // The no-op update locks an existing attempt row until the login transaction ends.
  await db.createQueryBuilder().insert().into(LoginAttempt)
    .values({ emailKey, windowStart }).orUpdate(["email_key"], ["email_key"]).execute();
  return db.findOneByOrFail(LoginAttempt, { emailKey });
}

export async function saveFailure(db: EntityManager, emailKey: Buffer, windowStart: Date, failures: number, blockedUntil: Date | null) {
  await db.update(LoginAttempt, { emailKey }, { windowStart, failures, blockedUntil });
}

export async function clearAttempts(db: EntityManager, emailKey: Buffer) {
  await db.delete(LoginAttempt, { emailKey });
}
