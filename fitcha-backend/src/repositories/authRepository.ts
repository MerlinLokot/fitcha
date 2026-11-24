import type { Db } from "../db/pool";
import type { User } from "./userRepository";

export async function insertSession(db: Db, tokenHash: Buffer, userId: string, created: Date, expires: Date) {
  await db.query(
    "INSERT INTO user_sessions (token_hash, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)",
    [tokenHash, userId, created, expires],
  );
}

export async function findSessionUser(db: Db, tokenHash: Buffer) {
  const { rows } = await db.query<User>(
    `SELECT u.id, u.full_name AS "fullName", u.email
     FROM user_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function deleteSession(db: Db, tokenHash: Buffer) {
  await db.query("DELETE FROM user_sessions WHERE token_hash = $1", [tokenHash]);
}

export async function lockAttempts(db: Db, key: Buffer, now: Date) {
  const { rows: [attempt] } = await db.query<{ windowStart: Date; failures: number; blockedUntil: Date | null }>(
    `INSERT INTO login_attempts (email_key, window_start) VALUES ($1, $2)
     ON CONFLICT (email_key) DO UPDATE SET email_key = EXCLUDED.email_key
     RETURNING window_start AS "windowStart", failures, blocked_until AS "blockedUntil"`,
    [key, now],
  );
  return attempt;
}

export async function saveFailure(db: Db, key: Buffer, windowStart: Date, failures: number, blockedUntil: Date | null) {
  await db.query(
    "UPDATE login_attempts SET window_start = $2, failures = $3, blocked_until = $4 WHERE email_key = $1",
    [key, windowStart, failures, blockedUntil],
  );
}

export async function clearAttempts(db: Db, key: Buffer) {
  await db.query("DELETE FROM login_attempts WHERE email_key = $1", [key]);
}
