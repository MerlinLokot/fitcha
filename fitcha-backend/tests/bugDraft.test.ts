/** Проверка полей нового бага (BugDraft) по словарю данных. */
import { describe, expect, it } from "vitest";
import { validateBugDraft } from "../src/domain/bugDraft";
import { AccessPolicy } from "../src/domain/accessPolicy";
import { Project } from "../src/models/project";
import { ProjectMember } from "../src/models/projectMember";

const valid = {
  projectId: "10000000-0000-4000-8000-000000000001",
  title: "Не работает кнопка",
  stepsToReproduce: "1. Нажать кнопку",
  expectedResult: "Заказ создан",
  actualResult: "Ничего не происходит",
};

describe("validateBugDraft", () => {
  it("принимает корректный баг и ставит приоритет «Средний» по умолчанию (BR-06)", () => {
    const r = validateBugDraft(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.draft.priority).toBe("MEDIUM");
  });

  it("сообщает обо всех незаполненных обязательных полях сразу (Э-05.1)", () => {
    const r = validateBugDraft({});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.fields).sort()).toEqual(
        ["actualResult", "expectedResult", "projectId", "stepsToReproduce", "title"].sort(),
      );
    }
  });

  it("строка из пробелов считается пустой", () => {
    const r = validateBugDraft({ ...valid, title: "     " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fields.title).toBe("Обязательное поле");
  });

  it("название 5–150 символов", () => {
    const short = validateBugDraft({ ...valid, title: "Баг" });
    const long = validateBugDraft({ ...valid, title: "x".repeat(151) });
    expect(short.ok || long.ok).toBe(false);
    if (!short.ok) expect(short.fields.title).toMatch(/Не меньше 5/);
    if (!long.ok) expect(long.fields.title).toMatch(/Не больше 150/);
  });

  it("неизвестный приоритет — ошибка", () => {
    const r = validateBugDraft({ ...valid, priority: "URGENT" });
    expect(r.ok).toBe(false);
  });
});

describe("AccessPolicy.canCreateBug (BR-04)", () => {
  const m = (...roles: ("MANAGER" | "DEVELOPER" | "TESTER")[]) => Object.assign(new ProjectMember(), {
    projectId: "project-1", roleAssignments: roles.map((role) => ({ role })),
  });
  const project = (status: Project["status"]) => Object.assign(new Project(), { id: "project-1", status });
  it("тестировщик в активном ПО — может", () => expect(AccessPolicy.canCreateBug(m("TESTER"), project("ACTIVE"))).toBe(true));
  it("тестировщик в архивном ПО — нет", () => expect(AccessPolicy.canCreateBug(m("TESTER"), project("ARCHIVED"))).toBe(false));
  it("менеджер и разработчик — нет", () => {
    expect(AccessPolicy.canCreateBug(m("MANAGER"), project("ACTIVE"))).toBe(false);
    expect(AccessPolicy.canCreateBug(m("DEVELOPER"), project("ACTIVE"))).toBe(false);
  });
});
