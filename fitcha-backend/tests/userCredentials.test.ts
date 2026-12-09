import { describe, expect, it } from "vitest";
import { checkPassword, hashPassword, normalizeEmail, registrationFields } from "../src/domain/userCredentials";

describe("registration and password storage", () => {
  const input = { fullName: "  Иван Иванов ", email: " EXAMPLE@Student.Test ", password: "пароль#1", confirmPassword: "пароль#1" };

  it("normalizes identity fields but keeps password characters", () => {
    expect(registrationFields(input)).toEqual({ ok: true, fullName: "Иван Иванов", email: "example@student.test", password: "пароль#1" });
    expect(normalizeEmail("example..bad@test.example")).toBeNull();
    expect(normalizeEmail("example@test")).toBeNull();
  });

  it("reports all invalid registration fields", () => {
    expect(registrationFields({ fullName: " ", email: "bad", password: "1234567", confirmPassword: "other" })).toMatchObject({
      ok: false, fields: { fullName: expect.any(String), email: expect.any(String), password: expect.any(String), confirmPassword: expect.any(String) },
    });
  });

  it("enforces inclusive name and password boundaries", () => {
    for (const [nameSize, passwordSize] of [[2, 8], [100, 64]]) {
      const password = "🔐".repeat(passwordSize);
      expect(registrationFields({ ...input, fullName: "я".repeat(nameSize), password, confirmPassword: password }).ok).toBe(true);
    }
    const tooLong = "x".repeat(65);
    expect(registrationFields({ ...input, fullName: "a".repeat(101), password: tooLong, confirmPassword: tooLong }).ok).toBe(false);
  });

  it("uses distinct salts and compares only with a valid stored hash", async () => {
    const first = await hashPassword(input.password);
    const second = await hashPassword(input.password);
    expect(first).not.toBe(second);
    expect(first).not.toContain(input.password);
    await expect(checkPassword(input.password, first)).resolves.toBe(true);
    await expect(checkPassword("wrongPass", first)).resolves.toBe(false);
    await expect(checkPassword(input.password, null)).resolves.toBe(false);
  });
});
