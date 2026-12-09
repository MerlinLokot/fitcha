import { database } from "../db/database.js";
import { notFound } from "../http/errors.js";
import { countUnread, findNotificationForUpdate, markAllNotificationsRead, recentNotifications, saveNotificationReadState } from "../repositories/notificationRepository.js";

export async function listNotifications(userId: string) {
  const [items, unread] = await Promise.all([recentNotifications(database.manager, userId), countUnread(database.manager, userId)]);
  return { items: items.map((item) => item.toView()), unread };
}

export async function readNotification(userId: string, id: number) {
  await database.transaction(async (tx) => {
    const notification = await findNotificationForUpdate(tx, userId, id);
    if (!notification) throw notFound("Уведомление не найдено");
    notification.markRead();
    await saveNotificationReadState(tx, notification);
  });
}

export async function readAllNotifications(userId: string) {
  await markAllNotificationsRead(database.manager, userId);
}
