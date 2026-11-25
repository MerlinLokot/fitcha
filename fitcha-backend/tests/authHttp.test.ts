import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, testCookie } from "./httpFixture";
import { testDatabaseUrl } from "./postgresFixture";

describe.skipIf(!testDatabaseUrl)("HTTP authentication", () => {
  let app: Awaited<ReturnType<typeof startTestApp>>;
  beforeAll(async () => { app = await startTestApp(); });
  afterAll(async () => { await app?.close(); });

  it("uses session cookies instead of trusting a user header, and logs out on the server", async () => {
    const headers = { "Content-Type": "application/json", Origin: app.origin };
    const body = { fullName: "Demo User", email: "demo@example.test", password: "a-test-password", confirmPassword: "a-test-password" };
    const registered = await app.request("/auth/register", { method: "POST", headers, body: JSON.stringify(body) });
    expect(registered.status).toBe(201);
    expect(registered.headers.get("set-cookie")).toMatch(/HttpOnly.*SameSite=Lax/i);
    const cookie = testCookie(registered);
    const profile = await app.request("/me", { headers: { Cookie: cookie } });
    expect(profile.status).toBe(200);
    const { user } = await profile.json();
    expect(user).toMatchObject({ email: body.email });
    expect(user).not.toHaveProperty("passwordHash");
    expect((await app.request("/me", { headers: { "X-User-Id": user.id } })).status).toBe(401);

    const blocked = await app.request("/auth/logout", { method: "POST", headers: { Cookie: cookie, Origin: "https://other.example.test" } });
    expect(blocked.status).toBe(403);
    expect((await app.request("/me", { headers: { Cookie: cookie } })).status).toBe(200);

    const loggedOut = await app.request("/auth/logout", { method: "POST", headers: { Cookie: cookie, Origin: app.origin } });
    expect(loggedOut.status).toBe(204);
    expect(loggedOut.headers.get("set-cookie")).toMatch(/fitcha_session=;/);
    expect((await app.request("/me", { headers: { Cookie: cookie } })).status).toBe(401);

    const signedIn = await app.request("/auth/login", { method: "POST", headers, body: JSON.stringify(body) });
    expect(signedIn.status).toBe(204);
    const newCookie = testCookie(signedIn);
    expect(newCookie).not.toBe(cookie);
    expect((await app.request("/me", { headers: { Cookie: newCookie } })).status).toBe(200);
  });
});
