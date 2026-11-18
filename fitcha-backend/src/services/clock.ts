/**
 * Сегодняшняя дата по часовому поясу системы (BR-15: по умолчанию Asia/Tomsk).
 * Формат YYYY-MM-DD, как у дедлайна в API.
 */
const TIMEZONE = process.env.TIMEZONE ?? "Asia/Tomsk";

export function today(): string {
  // Локаль en-CA форматирует дату как YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date());
}
