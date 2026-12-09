import { Pool } from "pg";
import { hashPassword, validPassword } from "../domain/userCredentials.js";

const seedEmails = ["ivanov", "petrov", "sidorova", "kuznetsov", "smirnova"].map((name) => name + "@fitcha.local");

async function main() {
  const target = process.env.FITCHA_DEMO_DATABASE_URL;
  const password = process.env.FITCHA_DEMO_PASSWORD;
  if (process.env.NODE_ENV === "production" || !target || !validPassword(password)) {
    throw new Error("Укажите FITCHA_DEMO_DATABASE_URL и FITCHA_DEMO_PASSWORD (8–64 символа) вне production.");
  }
  const url = new URL(target);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || !/^\/fitcha_demo(?:_[a-z0-9_]+)?$/.test(url.pathname)) {
    throw new Error("Разрешена только отдельная локальная демонстрационная база fitcha_demo.");
  }
  const db = new Pool({ connectionString: target });
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    let updated = 0;
    for (const email of seedEmails) {
      const { rowCount } = await client.query(
        "UPDATE users SET password_hash = $2 WHERE email = $1 AND password_hash IS NULL",
        [email, await hashPassword(password)],
      );
      updated += rowCount ?? 0;
    }
    await client.query("COMMIT");
    console.log(`Демонстрационные пароли настроены для ${updated} аккаунтов.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await db.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Не удалось настроить демонстрационные пароли.");
  process.exitCode = 1;
});
