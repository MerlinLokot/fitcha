import type { EntityManager } from "typeorm";
import type { NotificationType } from "../domain/enums.js";
import { Notification } from "../models/notification.js";

export function recentNotifications(db: EntityManager, recipientId: string) {
  return db.find(Notification, {
    where: { recipientId },
    order: { createdAt: "DESC", id: "DESC" },
    take: 20,
  });
}

export function findNotificationForUpdate(db: EntityManager, recipientId: string, id: number) {
  return db.findOne(Notification, { where: { recipientId, id }, lock: { mode: "pessimistic_write" } });
}

export async function saveNotificationReadState(db: EntityManager, notification: Notification) {
  const { id, recipientId, read } = notification;
  await db.update(Notification, { id, recipientId }, { read });
}

export async function markAllNotificationsRead(db: EntityManager, recipientId: string) {
  await db.update(Notification, { recipientId }, { read: true });
}

export async function notifyRecipients(
  db: EntityManager,
  actorId: string,
  recipientIds: readonly (string | null)[],
  notification: { type: NotificationType; text: string; bugId?: number; projectId: string },
) {
  const recipients = [...new Set(recipientIds)].filter((id): id is string => id !== null && id !== actorId);
  if (recipients.length) await db.insert(Notification, recipients.map((recipientId) => ({ ...notification, recipientId })));
}

export function countUnread(db: EntityManager, recipientId: string) {
  return db.countBy(Notification, { recipientId, read: false });
}
