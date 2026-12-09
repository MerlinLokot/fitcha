import { applyMigrations } from "./migrations.js";
import { inTransaction, pool } from "./scriptPool.js";

try {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--baseline")) {
    throw new Error("Использование: npm run db:migrate [-- --baseline]");
  }
  const { baselined, executed } = await inTransaction((client) =>
    applyMigrations(client, { baseline: args.includes("--baseline") }),
  );
  for (const name of baselined) console.log(`Учтена существующая схема: ${name}`);
  for (const name of executed) console.log(`Применена миграция: ${name}`);
  if (!baselined.length && !executed.length) console.log("Схема БД уже актуальна.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
