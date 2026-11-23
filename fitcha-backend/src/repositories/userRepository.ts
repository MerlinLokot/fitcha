import type { Db } from "../db/pool";
import type { Role } from "../domain/enums";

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

export async function listUsersWithMemberships(db: Db) {
  const { rows } = await db.query<
    User & { memberships: { projectName: string; roles: Role[] }[] | null }
  >(`
    SELECT u.id, u.full_name AS "fullName", u.email,
           json_agg(json_build_object('projectName', p.name, 'roles', r.roles) ORDER BY p.name)
             FILTER (WHERE p.id IS NOT NULL) AS memberships
    FROM users u
    LEFT JOIN project_members m ON m.user_id = u.id
    LEFT JOIN projects p ON p.id = m.project_id
    LEFT JOIN LATERAL (
      SELECT array_agg(role::text ORDER BY role) AS roles
      FROM project_member_roles WHERE member_id = m.id
    ) r ON true
    GROUP BY u.id
    ORDER BY u.full_name`);
  return rows.map((u) => ({ ...u, memberships: u.memberships ?? [] }));
}
