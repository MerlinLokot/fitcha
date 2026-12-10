import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { createTestSchema, migrateTestSchema, testDatabaseUrl } from "./postgresFixture";

const base = ["001_projects_and_members.sql", "002_bugs_and_history.sql", "003_notifications.sql"];
const auth = "004_auth.sql";
const later = ["005_commit_links.sql", "006_bug_comments.sql", "007_deadline_notifications.sql", "008_bug_attachments.sql", "009_single_project_manager.sql", "010_project_manager_reference.sql"];
const sql = (name: string) => readFile(new URL(`../db/migrations/${name}`, import.meta.url), "utf8");

describe.skipIf(!testDatabaseUrl)("SQL migrations", () => {
  it("applies the ordered migrations exactly once across concurrent runs", async () => {
    const { db, close } = await createTestSchema({ migrate: false });
    try {
      const results = await Promise.all([migrateTestSchema(db), migrateTestSchema(db)]);
      expect(results.flatMap((result) => result.executed)).toEqual([...base, auth, ...later]);
      expect((await db.query("SELECT name FROM fitcha_schema_migrations ORDER BY name")).rows)
        .toEqual([...base, auth, ...later].map((name) => ({ name })));
    } finally {
      await close();
    }
  });

  it.each([false, true])("preserves existing users when adopting the old schema (auth already applied: %s)", async (withAuth) => {
    const { db, close } = await createTestSchema({ migrate: false });
    try {
      for (const name of base) await db.query(await sql(name));
      const { rows: [{ id }] } = await db.query(
        "INSERT INTO users (full_name, email) VALUES ('Test User', 'user@example.test') RETURNING id",
      );
      if (withAuth) {
        await db.query(await sql(auth));
        await db.query("UPDATE users SET password_hash = $1 WHERE id = $2", ["existing-test-hash", id]);
        await db.query(`
          CREATE TABLE fitcha_schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
          INSERT INTO fitcha_schema_migrations (name) VALUES ('001_auth.sql');
        `);
      }
      await expect(migrateTestSchema(db)).rejects.toThrow("--baseline");
      expect(await migrateTestSchema(db, true)).toEqual({
        baselined: withAuth ? [...base, auth] : base,
        executed: withAuth ? later : [auth, ...later],
      });
      expect((await db.query("SELECT id, password_hash FROM users")).rows)
        .toEqual([{ id, password_hash: withAuth ? "existing-test-hash" : null }]);
      expect(await migrateTestSchema(db)).toEqual({ baselined: [], executed: [] });
    } finally {
      await close();
    }
  });

  it("restores the original manager and preserves the other project roles", async () => {
    const { db, close } = await createTestSchema({ migrate: false });
    try {
      for (const name of base) await db.query(await sql(name));
      await db.query(`
        INSERT INTO projects (name, created_at) VALUES ('Existing project', '2026-01-01');
        INSERT INTO users (full_name, email) VALUES
          ('Creator', 'creator@example.test'), ('Second manager', 'second@example.test'), ('Third manager', 'third@example.test');
        INSERT INTO project_members (project_id, user_id, added_at)
        SELECT p.id, u.id, CASE WHEN email = 'creator@example.test' THEN p.created_at ELSE p.created_at + interval '1 day' END
        FROM projects p CROSS JOIN users u;
        INSERT INTO project_member_roles (member_id, role)
        SELECT m.id, role::role
        FROM project_members m JOIN users u ON u.id = m.user_id
        CROSS JOIN (VALUES ('creator@example.test', 'TESTER'), ('second@example.test', 'MANAGER'),
          ('second@example.test', 'DEVELOPER'), ('third@example.test', 'MANAGER')) r(email, role)
        WHERE u.email = r.email;
      `);
      await migrateTestSchema(db, true);
      expect((await db.query(`
        SELECT u.email, r.role FROM project_members m
        JOIN users u ON u.id = m.user_id JOIN project_member_roles r ON r.member_id = m.id
        ORDER BY u.email, r.role
      `)).rows).toEqual([
        { email: "creator@example.test", role: "MANAGER" },
        { email: "creator@example.test", role: "TESTER" },
        { email: "second@example.test", role: "DEVELOPER" },
      ]);
      expect((await db.query(`
        SELECT u.email FROM projects p
        JOIN project_members m ON m.id = p.project_manager_id
        JOIN users u ON u.id = m.user_id
      `)).rows).toEqual([{ email: "creator@example.test" }]);
      expect((await db.query("SELECT count(*)::int AS count FROM project_members")).rows).toEqual([{ count: 2 }]);
    } finally {
      await close();
    }
  });

  it("rejects baselining an incomplete schema without leaving a migration ledger", async () => {
    const { db, close } = await createTestSchema({ migrate: false });
    try {
      await db.query(await sql(base[0]));
      await expect(migrateTestSchema(db, true)).rejects.toThrow("Baseline");
      expect((await db.query("SELECT to_regclass('fitcha_schema_migrations') AS ledger")).rows)
        .toEqual([{ ledger: null }]);
    } finally {
      await close();
    }
  });
});
