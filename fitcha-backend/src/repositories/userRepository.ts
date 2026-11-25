import type { Db } from "../db/pool";

export type UserRef = { id: string; fullName: string };
export type User = UserRef & { email: string };

export async function findCredentials(db: Db, email: string) {
  const { rows } = await db.query<User & { passwordHash: string | null }>(
    `SELECT id, full_name AS "fullName", email, password_hash AS "passwordHash" FROM users WHERE email = $1`,
    [email],
  );
  return rows[0] ?? null;
}
export async function insertUser(db: Db, fullName: string, email: string, passwordHash: string) {
  const { rows } = await db.query<User>(
    `INSERT INTO users (full_name, email, password_hash) VALUES ($1,$2,$3)
     ON CONFLICT (email) DO NOTHING RETURNING id, full_name AS "fullName", email`,
    [fullName, email, passwordHash],
  );
  return rows[0] ?? null;
}

export async function findUserById(db: Db, id: string): Promise<User | null> {
  const { rows } = await db.query<User>(
    `SELECT id, full_name AS "fullName", email FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}
