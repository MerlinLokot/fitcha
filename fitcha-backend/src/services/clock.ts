const TIMEZONE = process.env.TIMEZONE ?? "Asia/Tomsk";

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date());
}
