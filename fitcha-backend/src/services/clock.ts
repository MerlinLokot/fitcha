export const TIMEZONE = process.env.TIMEZONE ?? "Asia/Tomsk";

export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(now);
}
