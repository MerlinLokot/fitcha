import { describe, expect, it } from "vitest";
import { applyMigrations } from "../src/db/migrations";
import { createTestSchema, testDatabaseUrl } from "./postgresFixture";

describe.skipIf(!testDatabaseUrl)("auth migrations on existing data", () => {
  it("preserves users, memberships and existing events, and runs once", async () => {
    const fixture = await createTestSchema();
    try {
      const { db } = fixture;
      const { rows: [user] } = await db.query("INSERT INTO users (full_name,email) VALUES ('Tester','test@example.test') RETURNING id");
      const { rows: [project] } = await db.query("INSERT INTO projects (name) VALUES ('Project') RETURNING id");
      const { rows: [member] } = await db.query("INSERT INTO project_members (project_id,user_id) VALUES ($1,$2) RETURNING id", [project.id, user.id]);
      await db.query("INSERT INTO project_member_roles VALUES ($1,'TESTER')", [member.id]);
      const { rows: [bug] } = await db.query(`
        INSERT INTO bugs (project_id, title, steps_to_reproduce, expected_result, actual_result, author_id)
        VALUES ($1, 'Example bug', 'steps', 'expected', 'actual', $2) RETURNING id
      `, [project.id, user.id]);
      await db.query("INSERT INTO bug_events (bug_id,type,author_id) VALUES ($1,'CREATED',$2)", [bug.id, user.id]);
      const migrate = async () => {
        const client = await db.connect();
        try {
          await client.query("BEGIN");
          await applyMigrations(client);
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      };
      await Promise.all([migrate(), migrate()]);
      expect((await db.query("SELECT id,password_hash FROM users")).rows).toEqual([{ id: user.id, password_hash: null }]);
      expect((await db.query("SELECT role FROM project_member_roles")).rows).toEqual([{ role: "TESTER" }]);
      expect((await db.query("SELECT bug_id FROM bug_events")).rows).toEqual([{ bug_id: bug.id }]);
      expect((await db.query("SELECT name FROM fitcha_schema_migrations")).rows).toEqual([{ name: "001_auth.sql" }]);
    } finally {
      await fixture.close();
    }
  });
});
