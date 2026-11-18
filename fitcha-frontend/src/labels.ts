/**
 * Подписи перечислений для интерфейса (раздел «Перечисления»):
 * в БД и API хранятся коды, в интерфейсе показываются подписи.
 */
import type { BugAction, BugStatus, EventType, Priority, RejectionReason, Role } from "./api/types";

export const STATUS_LABEL: Record<BugStatus, string> = {
  NEW: "Новый",
  PLANNED: "Запланирован",
  IN_PROGRESS: "В работе",
  IN_REVIEW: "На проверке",
  RETURNED: "На доработке",
  CLOSED: "Закрыт",
  REJECTED: "Отклонён",
};
export const STATUSES = Object.keys(STATUS_LABEL) as BugStatus[];

export const PRIORITY_LABEL: Record<Priority, string> = {
  CRITICAL: "Критический",
  HIGH: "Высокий",
  MEDIUM: "Средний",
  LOW: "Низкий",
};
export const PRIORITIES = Object.keys(PRIORITY_LABEL) as Priority[];

export const ROLE_LABEL: Record<Role, string> = {
  MANAGER: "Менеджер проекта",
  DEVELOPER: "Разработчик",
  TESTER: "Тестировщик",
};

export const ACTION_LABEL: Record<BugAction, string> = {
  PLAN: "Запланировать",
  REPLAN: "Перепланировать",
  REJECT: "Отклонить баг",
  TAKE: "Взять в работу",
  SUBMIT: "Передать на проверку",
  CLOSE: "Закрыть баг",
  RETURN: "Вернуть на доработку",
  COMMENT: "Комментировать",
  ADD_ATTACHMENT: "Добавить файл",
};

export const EVENT_LABEL: Record<EventType, string> = {
  CREATED: "создал(а) баг",
  PLANNED: "запланировал(а) исправление",
  REPLANNED: "перепланировал(а)",
  REJECTED: "отклонил(а) баг",
  TAKEN: "взял(а) в работу",
  SUBMITTED: "передал(а) на проверку",
  RETURNED: "вернул(а) на доработку",
  CLOSED: "закрыл(а) баг",
  COMMENTED: "прокомментировал(а)",
  ATTACHMENT_ADDED: "добавил(а) файл",
};

export const REJECTION_LABEL: Record<RejectionReason, string> = {
  DUPLICATE: "Дубликат",
  CANNOT_REPRODUCE: "Не воспроизводится",
  NOT_A_BUG: "Не является багом",
  WONT_FIX: "Не будет исправлен",
};

/** 2026-11-19 → 19.11.2026 */
export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

/** Время события по местному часовому поясу: 19.11.2026 10:12 */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** «Иванов И.» → «ИИ» для аватара */
export function initials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
