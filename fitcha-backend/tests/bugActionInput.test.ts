import { describe, expect, it } from "vitest";
import { planFields } from "../src/domain/bugActionInput";

describe("planning input", () => {
  const today = "2026-11-27";
  const plan = { assigneeId: "00000000-0000-4000-8000-000000000001", deadline: today, planningBasis: "valid text" };

  it("accepts today, defaults the priority and trims the explanation", () => {
    expect(planFields({ ...plan, planningBasis: "  valid text  " }, today, "LOW")).toEqual({
      ok: true, plan: { ...plan, priority: "LOW" },
    });
  });

  it("rejects invalid dates, developers, priority and description length", () => {
    for (const deadline of ["2026-11-26", "2027-02-29", "2026-11-31", "11/28/2026"]) {
      expect(planFields({ ...plan, deadline, assigneeId: "not-id", priority: "OTHER", planningBasis: "x".repeat(1001) }, today, "LOW")).toMatchObject({
        ok: false, fields: { deadline: expect.any(String), assigneeId: expect.any(String), priority: expect.any(String), planningBasis: expect.any(String) },
      });
    }
    expect(planFields({ ...plan, planningBasis: "ю".repeat(1000) }, today, "LOW").ok).toBe(true);
  });
});
