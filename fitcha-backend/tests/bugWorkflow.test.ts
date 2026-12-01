/**
 * Юнит-тесты BugWorkflow: все переходы T2–T8 и запрещённые комбинации
 * статуса и роли (нефункциональное требование «Проверка»).
 * Каждая строка таблицы «Статусы и переходы» — отдельный тест.
 */
import { describe, expect, it } from "vitest";
import { Bug } from "../src/models/bug";
import { bugWorkflow, TRANSITIONS } from "../src/domain/bugWorkflow";
import { Project } from "../src/models/project";
import { ProjectMember } from "../src/models/projectMember";

const checkAction = bugWorkflow.checkAction.bind(bugWorkflow);
const allowedActions = (bug: Bug, actor: ProjectMember) => [...bugWorkflow.allowedActions(bug, actor)];
const { isFinal, isOverdue, statusAfter: nextStatus } = Bug;
import { BUG_STATUSES, type BugAction, type BugStatus, type ProjectStatus, type Role } from "../src/domain/enums";

const DEV = "dev-1";
const OTHER_DEV = "dev-2";

const actor = (userId: string, ...roles: Role[]) => Object.assign(new ProjectMember(), {
  projectId: "project-1",
  userId,
  roleAssignments: roles.map((role) => ({ role })),
});
const manager = actor("mgr", "MANAGER");
const developer = actor(DEV, "DEVELOPER"); // ответственный в тестах
const otherDeveloper = actor(OTHER_DEV, "DEVELOPER");
const tester = actor("qa", "TESTER");
const stranger = actor("x"); // не участник ПО

const bug = (status: BugStatus, overrides: { projectId?: string; projectStatus?: ProjectStatus } = {}) => {
  const { projectId = "project-1", projectStatus = "ACTIVE" } = overrides;
  return Object.assign(new Bug(), {
    status,
    assigneeId: status === "NEW" ? null : DEV,
    projectId,
    project: Object.assign(new Project(), { id: projectId, status: projectStatus }),
  });
};

describe("таблица переходов", () => {
  it("содержит ровно переходы T2–T8 из модели", () => {
    expect(TRANSITIONS.map((t) => `${t.id}:${t.action}`)).toEqual([
      "T2:PLAN",
      "T3:REPLAN",
      "T4:REJECT",
      "T5:TAKE",
      "T6:SUBMIT",
      "T7:CLOSE",
      "T8:RETURN",
    ]);
  });
});

// Разрешённые переходы: [номер, действие, из статуса, кто, в статус]
const allowed: [string, BugAction, BugStatus, ProjectMember, BugStatus][] = [
  ["T2", "PLAN", "NEW", manager, "PLANNED"],
  ["T3", "REPLAN", "PLANNED", manager, "PLANNED"],
  ["T3", "REPLAN", "IN_PROGRESS", manager, "IN_PROGRESS"],
  ["T3", "REPLAN", "RETURNED", manager, "RETURNED"],
  ["T4", "REJECT", "NEW", manager, "REJECTED"],
  ["T4", "REJECT", "PLANNED", manager, "REJECTED"],
  ["T5", "TAKE", "PLANNED", developer, "IN_PROGRESS"],
  ["T6", "SUBMIT", "IN_PROGRESS", developer, "IN_REVIEW"],
  ["T6", "SUBMIT", "RETURNED", developer, "IN_REVIEW"],
  ["T7", "CLOSE", "IN_REVIEW", tester, "CLOSED"],
  ["T8", "RETURN", "IN_REVIEW", tester, "RETURNED"],
];

describe.each(allowed)("%s %s из %s", (_id, action, from, who, to) => {
  it("разрешён нужной роли", () => {
    expect(checkAction(bug(from), who, action).ok).toBe(true);
    expect(allowedActions(bug(from), who)).toContain(action);
  });
  it(`переводит баг в ${to}`, () => {
    expect(nextStatus(action, bug(from))).toBe(to);
  });
});

describe("запрещённые комбинации статуса и роли", () => {
  it("переход из неподходящего статуса → 409 INVALID_TRANSITION", () => {
    for (const t of TRANSITIONS) {
      for (const status of BUG_STATUSES.filter((s) => !t.from.includes(s))) {
        const who = t.action === "TAKE" || t.action === "SUBMIT" ? developer : t.action === "CLOSE" || t.action === "RETURN" ? tester : manager;
        const r = checkAction(bug(status), who, t.action);
        expect(r, `${t.id} ${t.action} из ${status}`).toMatchObject({ ok: false, error: "INVALID_TRANSITION" });
      }
    }
  });

  it("T2–T4 не может выполнить не менеджер → 403", () => {
    for (const who of [developer, tester]) {
      expect(checkAction(bug("NEW"), who, "PLAN")).toMatchObject({ ok: false, error: "FORBIDDEN" });
      expect(checkAction(bug("NEW"), who, "REJECT")).toMatchObject({ ok: false, error: "FORBIDDEN" });
      expect(checkAction(bug("IN_PROGRESS"), who, "REPLAN")).toMatchObject({ ok: false, error: "FORBIDDEN" });
    }
  });

  it("T5, T6: только ответственный (BR-10), а не любой разработчик или менеджер", () => {
    for (const who of [otherDeveloper, manager, tester]) {
      expect(checkAction(bug("PLANNED"), who, "TAKE")).toMatchObject({ ok: false, error: "FORBIDDEN" });
      expect(checkAction(bug("IN_PROGRESS"), who, "SUBMIT")).toMatchObject({ ok: false, error: "FORBIDDEN" });
    }
  });

  it("T5: назначение сохраняется, но без роли разработчика нельзя взять баг в работу", () => {
    const assignedTester = actor(DEV, "TESTER");
    expect(checkAction(bug("PLANNED"), assignedTester, "TAKE")).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(allowedActions(bug("PLANNED"), assignedTester)).not.toContain("TAKE");
    expect(allowedActions(bug("PLANNED"), developer)).toContain("TAKE");
  });

  it("T7, T8: тестировщик, который сам ответственный, не может принять свою работу (BR-12)", () => {
    const testerAndAssignee = actor(DEV, "DEVELOPER", "TESTER");
    expect(checkAction(bug("IN_REVIEW"), testerAndAssignee, "CLOSE")).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(checkAction(bug("IN_REVIEW"), testerAndAssignee, "RETURN")).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(allowedActions(bug("IN_REVIEW"), testerAndAssignee)).not.toContain("CLOSE");
  });

  it("T7, T8 не может выполнить разработчик или менеджер без роли тестировщика", () => {
    for (const who of [developer, otherDeveloper, manager]) {
      expect(checkAction(bug("IN_REVIEW"), who, "CLOSE")).toMatchObject({ ok: false, error: "FORBIDDEN" });
    }
  });

  it("роли складываются: менеджер-тестировщик может и планировать, и проверять (BR-01)", () => {
    const both = actor("mt", "MANAGER", "TESTER");
    expect(allowedActions(bug("NEW"), both)).toEqual(expect.arrayContaining(["PLAN", "REJECT"]));
    expect(allowedActions(bug("IN_REVIEW"), both)).toEqual(expect.arrayContaining(["CLOSE", "RETURN"]));
  });

  it("не участник ПО не может ничего (BR-03)", () => {
    for (const status of BUG_STATUSES) expect(allowedActions(bug(status), stranger)).toEqual([]);
    expect(checkAction(bug("NEW"), stranger, "COMMENT")).toMatchObject({ ok: false, error: "FORBIDDEN" });
  });

  it("архивное ПО только для чтения (BR-17)", () => {
    const archived = bug("NEW", { projectStatus: "ARCHIVED" });
    expect(allowedActions(archived, manager)).toEqual([]);
    expect(checkAction(archived, manager, "PLAN")).toMatchObject({ ok: false, error: "FORBIDDEN" });
  });
});

it("не использует роль из другого ПО", () => {
  const subject = bug("NEW", { projectId: "project-2" });
  expect(allowedActions(subject, manager)).toEqual([]);
  expect(checkAction(subject, manager, "PLAN")).toMatchObject({ ok: false, error: "FORBIDDEN" });
});

describe("конечные статусы (BR-16)", () => {
  it("«Закрыт» и «Отклонён» — конечные, остальные нет", () => {
    expect(BUG_STATUSES.filter(isFinal)).toEqual(["CLOSED", "REJECTED"]);
  });
  it("в конечном статусе доступен только комментарий", () => {
    for (const status of ["CLOSED", "REJECTED"] as const) {
      for (const who of [manager, developer, tester]) {
        expect(allowedActions(bug(status), who)).toEqual(["COMMENT"]);
      }
    }
  });
});

describe("T3 перепланирование и BR-14", () => {
  it("смена ответственного в «В работе» или «На доработке» возвращает баг в «Запланирован»", () => {
    expect(nextStatus("REPLAN", bug("IN_PROGRESS"), { newAssigneeId: OTHER_DEV })).toBe("PLANNED");
    expect(nextStatus("REPLAN", bug("RETURNED"), { newAssigneeId: OTHER_DEV })).toBe("PLANNED");
  });
  it("без смены ответственного статус не меняется", () => {
    expect(nextStatus("REPLAN", bug("IN_PROGRESS"), { newAssigneeId: DEV })).toBe("IN_PROGRESS");
  });
});

describe("кнопки на карточке (allowedActions)", () => {
  it("менеджер на новом баге видит «Запланировать» и «Отклонить» (Э-06)", () => {
    expect(allowedActions(bug("NEW"), manager)).toEqual(["PLAN", "REJECT", "COMMENT", "ADD_ATTACHMENT"]);
  });
  it("тестировщик на проверке видит «Закрыть» и «Вернуть» (Э-10)", () => {
    expect(allowedActions(bug("IN_REVIEW"), tester)).toEqual(["CLOSE", "RETURN", "COMMENT", "ADD_ATTACHMENT"]);
  });
  it("ответственный на запланированном видит «Взять в работу» (Э-08)", () => {
    expect(allowedActions(bug("PLANNED"), developer)).toEqual(["TAKE", "COMMENT", "ADD_ATTACHMENT"]);
  });
});

describe("просрочка (BR-15)", () => {
  const today = "2026-11-19";
  it("просрочен, если дедлайн раньше сегодня и баг в работе", () => {
    for (const s of ["PLANNED", "IN_PROGRESS", "RETURNED"] as const) {
      expect(isOverdue(s, "2026-11-18", today)).toBe(true);
    }
  });
  it("дедлайн сегодня — ещё не просрочен", () => {
    expect(isOverdue("IN_PROGRESS", today, today)).toBe(false);
  });
  it("на проверке, закрытый и без дедлайна — не просрочен", () => {
    expect(isOverdue("IN_REVIEW", "2026-11-01", today)).toBe(false);
    expect(isOverdue("CLOSED", "2026-11-01", today)).toBe(false);
    expect(isOverdue("PLANNED", null, today)).toBe(false);
  });
});
