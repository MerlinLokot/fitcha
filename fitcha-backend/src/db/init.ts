import { readFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "./pool";
import { applyMigrations } from "./migrations";

async function main() {
  const sql = await readFile(path.resolve("db/init.sql"), "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.query(sql);
    await applyMigrations(client);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

main()
  .then(() => console.log("Схема БД создана из db/init.sql."))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
