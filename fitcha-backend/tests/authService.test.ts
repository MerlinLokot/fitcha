import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestSchema, testDatabaseUrl } from "./postgresFixture";

describe.skipIf(!testDatabaseUrl)("database-backed authentication", () => {
  let fixture: Awaited<ReturnType<typeof createTestSchema>>;
  let auth: typeof import("../src/services/authService");
  let database: typeof import("../src/db/database").database;
  const password = "a-test-password";
  const registration = (email: string) => ({ fullName: "Тестовый пользователь", email, password, confirmPassword: password });

  beforeAll(async () => {
    fixture = await createTestSchema();
    vi.stubEnv("DATABASE_URL", fixture.url);
    auth = await import("../src/services/authService");
    ({ database } = await import("../src/db/database"));
    await database.initialize();
  });

  afterAll(async () => {
    if (database?.isInitialized) await database.destroy();
    await fixture?.close();
    vi.unstubAllEnvs();
  });

  it("registers and issues one session for concurrent requests using the same email", async () => {
    const email = "one@example.test";
    const results = await Promise.allSettled([auth.register(registration(email)), auth.register(registration(email.toUpperCase()))]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "VALIDATION_ERROR", fields: { email: expect.any(String) } } });
    const { rows: [record] } = await fixture.db.query(
      "SELECT password_hash, count(s.token_hash)::int AS sessions FROM users u JOIN user_sessions s ON s.user_id=u.id WHERE email=$1 GROUP BY u.id",
      [email],
    );
    expect(record).toEqual({ password_hash: expect.stringMatching(/^scrypt-v1\$/), sessions: 1 });
  });

  it("expires sessions after seven days and invalidates a token on logout", async () => {
    const now = new Date();
    const recent = await auth.register(registration("session@example.test"), now);
    expect(recent.expiresAt.getTime() - now.getTime()).toBe(7 * 86400000);
    await expect(auth.sessionUser(recent.token)).resolves.toMatchObject({ email: "session@example.test" });
    await auth.logout(recent.token);
    await expect(auth.sessionUser(recent.token)).resolves.toBeNull();
    const old = await auth.register(registration("old@example.test"), new Date(now.getTime() - 8 * 86400000));
    await expect(auth.sessionUser(old.token)).resolves.toBeNull();
  });

  it("serializes failures, blocks at five and resets after ten minutes", async () => {
    const email = "locked@example.test";
    await auth.register(registration(email));
    let ms = Date.now();
    const clock = () => new Date(ms);
    const failures = await Promise.allSettled(Array.from({ length: 5 }, () => auth.login({ email, password: "wrong-password" }, clock)));
    expect(failures.filter((failure) => failure.status === "rejected" && failure.reason.code === "UNAUTHORIZED")).toHaveLength(4);
    expect(failures.filter((failure) => failure.status === "rejected" && failure.reason.code === "LOGIN_BLOCKED")).toHaveLength(1);
    await expect(auth.login({ email, password }, clock)).rejects.toMatchObject({ status: 429 });
    ms += 600000;
    const successes = await Promise.all([auth.login({ email, password }, clock), auth.login({ email, password }, clock)]);
    expect(successes[0].token).not.toBe(successes[1].token);
    await expect(auth.login({ email, password: "wrong-password" }, clock)).rejects.toMatchObject({ status: 401 });
  }, 15000);

  it("does not combine failures outside the same ten-minute window", async () => {
    const email = "unknown@example.test";
    let ms = Date.now();
    const clock = () => new Date(ms);
    for (let index = 0; index < 4; index++) {
      await expect(auth.login({ email, password: "wrong-password" }, clock)).rejects.toMatchObject({ status: 401 });
    }
    ms += 600000;
    await expect(auth.login({ email, password: "wrong-password" }, clock)).rejects.toMatchObject({ status: 401 });
  }, 15000);
});
