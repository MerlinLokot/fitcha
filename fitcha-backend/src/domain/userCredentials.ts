import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt) as (
  password: string, salt: Buffer, size: number, options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = "scrypt-v1";
const storedPattern = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
const fallbackSalt = randomBytes(16);

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  const [local, domain, extra] = email.split("@");
  if (!domain || extra !== undefined || email.length > 254 || local.length > 64) return null;
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local)) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) return null;
  return email;
}

export function validPassword(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 128) return false;
  const length = [...value].length;
  return length >= 8 && length <= 64;
}

export function registrationFields(body: unknown) {
  const input = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const length = [...fullName].length;
  const email = normalizeEmail(input.email);
  const password = input.password;
  const fields: Record<string, string> = {};
  if (length < 2 || length > 100 || fullName.includes("\0")) fields.fullName = "Введите ФИО от 2 до 100 символов";
  if (!email) fields.email = "Введите корректный email";
  if (!validPassword(password)) fields.password = "Пароль должен содержать от 8 до 64 символов";
  if (typeof input.confirmPassword !== "string" || input.confirmPassword !== password) {
    fields.confirmPassword = "Пароли не совпадают";
  }
  return Object.keys(fields).length
    ? { ok: false as const, fields }
    : { ok: true as const, fullName, email: email!, password: password as string };
}

export async function hashPassword(raw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(raw, salt, 32, options);
  return [format, salt.toString("hex"), key.toString("hex")].join("$");
}

export async function checkPassword(raw: string, passwordHash: string | null): Promise<boolean> {
  const stored = passwordHash?.match(storedPattern);
  const salt = stored ? Buffer.from(stored[1], "hex") : fallbackSalt;
  const key = await derive(raw, salt, 32, options);
  return !!stored && timingSafeEqual(key, Buffer.from(stored[2], "hex"));
}
