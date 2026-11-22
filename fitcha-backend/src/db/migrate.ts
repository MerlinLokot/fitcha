import { applyMigrations } from "./migrations";
import { inTransaction, pool } from "./pool";

inTransaction(applyMigrations)
  .then(() => console.log("Миграции БД применены."))
  .catch((error: unknown) => {
    console.error("Не удалось применить миграции:", error instanceof Error ? error.message : "ошибка БД");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
