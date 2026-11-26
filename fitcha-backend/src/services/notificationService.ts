import { pool } from "../db/pool";
import { notFound } from "../http/errors";
import { countUnread, markNotificationsRead, recentNotifications } from "../repositories/notificationRepository";

export async function listNotifications(userId: string) {
  const [items, unread] = await Promise.all([recentNotifications(pool, userId), countUnread(pool, userId)]);
  return { items, unread };
}

export async function readNotification(userId: string, id: number) {
  if (await markNotificationsRead(pool, userId, id) === 0) throw notFound("Уведомление не найдено");
}

export async function readAllNotifications(userId: string) {
  await markNotificationsRead(pool, userId);
}
