import { readdir, readFile } from "node:fs/promises";
import type { PoolClient } from "pg";

const directory = new URL("../../db/migrations/", import.meta.url);

/** Run on a transaction client so each migration and its ledger are committed together. */
export async function applyMigrations(client: PoolClient) {
  await client.query("SELECT pg_advisory_xact_lock(82461001)");
  await client.query(`
    CREATE TABLE IF NOT EXISTS fitcha_schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const { rows } = await client.query<{ name: string }>("SELECT name FROM fitcha_schema_migrations");
  const applied = new Set(rows.map(({ name }) => name));
  const files = (await readdir(directory)).filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const name of files) {
    if (applied.has(name)) continue;
    await client.query(await readFile(new URL(name, directory), "utf8"));
    await client.query("INSERT INTO fitcha_schema_migrations (name) VALUES ($1)", [name]);
  }
}
