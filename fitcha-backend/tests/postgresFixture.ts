import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { applyMigrations } from "../src/db/migrations";

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

export async function migrateTestSchema(db: Pool) {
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
}

export async function createTestSchema() {
  if (!testDatabaseUrl) throw new Error("Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  const url = new URL(testDatabaseUrl);
  if (!/test|stage2/i.test(url.pathname)) throw new Error("Expected a test database name.");
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const admin = new Pool({ connectionString: testDatabaseUrl });
  const baseSql = await readFile(new URL("../db/init.sql", import.meta.url), "utf8");
  await admin.query(`CREATE SCHEMA ${schema}`);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const db = new Pool({ connectionString: url.toString() });
  const close = async () => {
    await db.end();
    try {
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  };
  try {
    await db.query(baseSql);
    return { db, url: url.toString(), close };
  } catch (error) {
    await close();
    throw error;
  }
}
