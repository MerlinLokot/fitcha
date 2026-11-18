import pg from "pg";
import { config } from "../config";

// Даты без времени (deadline, planned_date) отдаём строкой YYYY-MM-DD, как требует API,
// а не объектом Date со сдвигом часового пояса.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);
// bigint (id бага) в JavaScript помещается в number для наших объёмов.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

export const pool = new pg.Pool({ connectionString: config.databaseUrl });

/** Клиент внутри транзакции: те же методы query, что и у pool. */
export type Db = pg.Pool | pg.PoolClient;

/**
 * Выполняет fn в одной транзакции: всё сохраняется вместе или не сохраняется ничего.
 * Нефункциональное требование «Целостность»: изменение бага, событие истории
 * и уведомления сохраняются одной транзакцией.
 */
export async function inTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
