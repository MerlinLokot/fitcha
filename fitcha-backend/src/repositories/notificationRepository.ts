import type { Db } from "../db/pool";
import type { NotificationType } from "../domain/enums";

export async function recentNotifications(db: Db, recipientId: string) {
  const { rows } = await db.query<{
    id: number; text: string; read: boolean; bugId: number | null; projectId: string | null; createdAt: Date;
  }>(`
    SELECT id, text, read, bug_id AS "bugId", project_id AS "projectId", created_at AS "createdAt"
    FROM notifications WHERE recipient_id = $1 ORDER BY created_at DESC, id DESC LIMIT 20
  `, [recipientId]);
  return rows;
}

export async function markNotificationsRead(db: Db, recipientId: string, id?: number) {
  const { rowCount } = await db.query(
    "UPDATE notifications SET read = true WHERE recipient_id = $1 AND ($2::bigint IS NULL OR id = $2)",
    [recipientId, id ?? null],
  );
  return rowCount ?? 0;
}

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

export async function notifyRecipients(
  db: Db,
  actorId: string,
  recipientIds: readonly (string | null)[],
  notification: { type: NotificationType; text: string; bugId: number; projectId: string },
) {
  for (const recipientId of new Set(recipientIds)) {
    if (recipientId && recipientId !== actorId) await insertNotification(db, { ...notification, recipientId });
  }
}

export async function countUnread(db: Db, userId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM notifications WHERE recipient_id = $1 AND NOT read`,
    [userId],
  );
  return rows[0].n;
}
