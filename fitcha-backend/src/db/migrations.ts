import { readdir, readFile } from "node:fs/promises";
import type { PoolClient } from "pg";

const directory = new URL("../../db/migrations/", import.meta.url);

const previousBase = [
  "001_projects_and_members.sql", "002_bugs_and_history.sql", "003_notifications.sql",
];
const previousBaseTables = [
  "users", "projects", "project_members", "project_member_roles", "releases", "bugs", "bug_events", "notifications",
];
const authMigration = "004_auth.sql";
const oldAuthMigration = "001_auth.sql";

export async function applyMigrations(client: PoolClient, { baseline = false } = {}) {
  await client.query("SELECT pg_advisory_xact_lock(82461001)");
  await client.query(`
    CREATE TABLE IF NOT EXISTS fitcha_schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const { rows } = await client.query<{ name: string }>("SELECT name FROM fitcha_schema_migrations");
  const applied = new Set(rows.map(({ name }) => name));
  const files = (await readdir(directory)).filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
  const baselined: string[] = [];
  const executed: string[] = [];
  const record = async (name: string) => {
    await client.query("INSERT INTO fitcha_schema_migrations (name) VALUES ($1)", [name]);
    applied.add(name);
  };

  if (!applied.has(previousBase[0])) {
    const { rows: columns } = await client.query<{ table_name: string; column_name: string }>(`
      SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema()
    `);
    const tables = new Set(columns.map(({ table_name }) => table_name));
    const auth = [
      columns.some(({ table_name, column_name }) => table_name === "users" && column_name === "password_hash"),
      tables.has("user_sessions"),
      tables.has("login_attempts"),
    ];
    const hasExistingSchema = previousBaseTables.some((table) => tables.has(table)) || auth.some(Boolean);
    if (!baseline && hasExistingSchema) {
      throw new Error("Схема Fitcha уже существует. Для базы из прежнего init.sql или прежней миграции используйте db:migrate -- --baseline.");
    }
    if (baseline) {
      if (!previousBaseTables.every((table) => tables.has(table)) ||
          (auth.some(Boolean) && !auth.every(Boolean)) ||
          (applied.has(oldAuthMigration) && !auth.every(Boolean))) {
        throw new Error("Схема не похожа на полную прежнюю схему Fitcha. Baseline не записан.");
      }
      baselined.push(...previousBase);
      if (auth.every(Boolean)) baselined.push(authMigration);
      for (const name of baselined) await record(name);
    }
  }

  for (const name of files) {
    if (applied.has(name)) continue;
    await client.query(await readFile(new URL(name, directory), "utf8"));
    await record(name);
    executed.push(name);
  }

  return { baselined, executed };
}
