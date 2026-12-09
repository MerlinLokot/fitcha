import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { createTestSchema, migrateTestSchema, testDatabaseUrl } from "./postgresFixture";

const base = ["001_projects_and_members.sql", "002_bugs_and_history.sql", "003_notifications.sql"];
const auth = "004_auth.sql";
const later = ["005_commit_links.sql", "006_bug_comments.sql", "007_deadline_notifications.sql", "008_bug_attachments.sql"];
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
