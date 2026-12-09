import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Не задана переменная окружения ${name}`);
  return value;
}

function databaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const url = new URL("postgresql://localhost");
  url.hostname = required("POSTGRES_HOST");
  url.username = encodeURIComponent(required("POSTGRES_USER"));
  url.password = encodeURIComponent(required("POSTGRES_PASSWORD"));
  url.pathname = "/" + encodeURIComponent(required("POSTGRES_DB"));
  return url.href;
}

const production = process.env.NODE_ENV === "production";
const corsOrigin = production ? required("CORS_ORIGIN") : process.env.CORS_ORIGIN ?? "http://localhost:5173";
const origin = new URL(corsOrigin);
if (origin.origin !== corsOrigin || (production && origin.protocol !== "https:")) {
  throw new Error("CORS_ORIGIN должен быть точным origin, в production — HTTPS");
}
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Некорректный PORT");
const proxy = process.env.TRUST_PROXY ?? "0";
if (proxy !== "0" && proxy !== "1") throw new Error("TRUST_PROXY должен быть 0 или 1");

export const config = {
  databaseUrl: databaseUrl(),
  port,
  corsOrigin,
  production,
  trustProxy: proxy === "1" ? 1 : false,
};
