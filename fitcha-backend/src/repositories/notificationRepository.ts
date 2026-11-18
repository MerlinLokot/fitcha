/** Хранилище уведомлений (notifications). Экран Э-04 появится на неделе 4. */
import type { Db } from "../db/pool";
import type { NotificationType } from "../domain/enums";

export async function insertNotification(
  db: Db,
  n: { recipientId: string; type: NotificationType; text: string; bugId?: number; projectId?: string },
) {
  await db.query(
    `INSERT INTO notifications (recipient_id, type, text, bug_id, project_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [n.recipientId, n.type, n.text, n.bugId ?? null, n.projectId ?? null],
  );
}

export async function countUnread(db: Db, userId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM notifications WHERE recipient_id = $1 AND NOT read`,
    [userId],
  );
  return rows[0].n;
}
