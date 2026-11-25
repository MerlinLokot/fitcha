import { once } from "node:events";
import { vi } from "vitest";
import { createTestSchema, migrateTestSchema } from "./postgresFixture";

export async function startTestApp() {
  const fixture = await createTestSchema();
  const origin = "http://localhost:5173";
  try {
    await migrateTestSchema(fixture.db);
    vi.stubEnv("DATABASE_URL", fixture.url);
    vi.stubEnv("CORS_ORIGIN", origin);
    const { createApp } = await import("../src/app");
    const { pool } = await import("../src/db/pool");
    const server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server address unavailable.");
    const request = (path: string, init?: RequestInit) =>
      fetch(`http://127.0.0.1:${address.port}/api${path}`, init);
    return {
      db: fixture.db,
      origin,
      request,
      close: async () => {
        try {
          await new Promise<void>((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
            server.closeAllConnections();
          });
          await pool.end();
        } finally {
          await fixture.close();
          vi.unstubAllEnvs();
        }
      },
    };
  } catch (error) {
    await fixture.close();
    vi.unstubAllEnvs();
    throw error;
  }
}

export function testCookie(response: Response) {
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error("Expected session cookie.");
  return cookie;
}
