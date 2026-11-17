/**
 * BugWorkflow (МПП, часть 2) — единственное место, где заданы переходы T1–T8
 * жизненного цикла бага (вкладка «Обзор», таблица «Статусы и переходы»;
 * диаграмма состояний; АД-00 «Жизненный цикл бага»).
 *
 * Модуль не знает ни про HTTP, ни про базу данных: это чистые функции,
 * поэтому каждый переход проверяется юнит-тестом (tests/bugWorkflow.test.ts).
 *
 * T1 (создание бага) — не переход между статусами, его правило в AccessPolicy.canCreateBug
 * и в BugService.createBug: новый баг всегда получает статус NEW.
 */
import type { BugAction, BugStatus, ProjectStatus } from "./enums";
import { isMember, type Membership } from "./accessPolicy";

/** Что о баге нужно знать правилам. */
export type BugState = {
  status: BugStatus;
  assigneeId: string | null;
  projectStatus: ProjectStatus;
};

export type Transition = {
  /** Номер перехода из таблицы T1–T8. */
  id: "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8";
  action: BugAction;
  from: readonly BugStatus[];
  /** Кто может выполнить переход (колонка «Кто»). */
  who: (bug: BugState, actor: Membership) => boolean;
  /** Колонка «Кто» словами — для сообщений и документации. */
  whoText: string;
};

const isManager = (_bug: BugState, a: Membership) => a.roles.has("MANAGER");
const isAssignee = (bug: BugState, a: Membership) => isMember(a) && bug.assigneeId === a.userId;
/** BR-12: проверяет тестировщик, который не является ответственным. */
const isReviewer = (bug: BugState, a: Membership) =>
  a.roles.has("TESTER") && bug.assigneeId !== a.userId;

export const TRANSITIONS: readonly Transition[] = [
  { id: "T2", action: "PLAN", from: ["NEW"], who: isManager, whoText: "менеджер" },
  {
    id: "T3",
    action: "REPLAN",
    from: ["PLANNED", "IN_PROGRESS", "RETURNED"],
    who: isManager,
    whoText: "менеджер",
  },
  { id: "T4", action: "REJECT", from: ["NEW", "PLANNED"], who: isManager, whoText: "менеджер" },
  { id: "T5", action: "TAKE", from: ["PLANNED"], who: isAssignee, whoText: "ответственный" },
  {
    id: "T6",
    action: "SUBMIT",
    from: ["IN_PROGRESS", "RETURNED"],
    who: isAssignee,
    whoText: "ответственный",
  },
  {
    id: "T7",
    action: "CLOSE",
    from: ["IN_REVIEW"],
    who: isReviewer,
    whoText: "тестировщик, не ответственный",
  },
  {
    id: "T8",
    action: "RETURN",
    from: ["IN_REVIEW"],
    who: isReviewer,
    whoText: "тестировщик, не ответственный",
  },
];

/** BR-16: «Закрыт» и «Отклонён» — конечные статусы. Bug.isFinal() в МПП. */
export function isFinal(status: BugStatus): boolean {
  return status === "CLOSED" || status === "REJECTED";
}

/**
 * Bug.isOverdue(today) в МПП, правило BR-15: дедлайн раньше сегодняшней даты,
 * а статус — «Запланирован», «В работе» или «На доработке».
 * Даты в формате YYYY-MM-DD можно сравнивать как строки.
 */
export function isOverdue(status: BugStatus, deadline: string | null, today: string): boolean {
  if (!deadline) return false;
  const tracked = status === "PLANNED" || status === "IN_PROGRESS" || status === "RETURNED";
  return tracked && deadline < today;
}

/** Bug.getKey() в МПП: номер BUG-N (BR-19). */
export function bugKey(id: number): string {
  return `BUG-${id}`;
}

/**
 * allowedActions(bug, actor) из МПП. По этому списку интерфейс показывает кнопки,
 * а сервер проверяет те же правила (checkAction), поэтому они не расходятся.
 */
export function allowedActions(bug: BugState, actor: Membership): BugAction[] {
  if (!isMember(actor)) return [];
  // BR-17: архивное ПО только для чтения
  if (bug.projectStatus === "ARCHIVED") return [];

  const result: BugAction[] = TRANSITIONS.filter(
    (t) => t.from.includes(bug.status) && t.who(bug, actor),
  ).map((t) => t.action);

  result.push("COMMENT"); // любой участник, любой статус (BR-16 разрешает комментарии)
  if (!isFinal(bug.status)) result.push("ADD_ATTACHMENT");
  return result;
}

export type CheckResult =
  | { ok: true; transition: Transition | null }
  | { ok: false; error: "FORBIDDEN" | "INVALID_TRANSITION"; message: string };

/**
 * Проверка перед выполнением действия (perform в МПП, СД-2).
 * Разделяет два вида отказа, как в таблице кодов ошибок API:
 *  - 403 FORBIDDEN — у пользователя нет права на это действие;
 *  - 409 INVALID_TRANSITION — текущий статус не допускает действие.
 */
export function checkAction(bug: BugState, actor: Membership, action: BugAction): CheckResult {
  if (!isMember(actor)) {
    return { ok: false, error: "FORBIDDEN", message: "Вы не участник этого ПО" };
  }
  if (bug.projectStatus === "ARCHIVED") {
    return { ok: false, error: "FORBIDDEN", message: "ПО в архиве: баги доступны только для чтения" };
  }
  if (action === "COMMENT") return { ok: true, transition: null };
  if (action === "ADD_ATTACHMENT") {
    return isFinal(bug.status)
      ? { ok: false, error: "INVALID_TRANSITION", message: "Баг в конечном статусе" }
      : { ok: true, transition: null };
  }

  const t = TRANSITIONS.find((x) => x.action === action);
  if (!t) return { ok: false, error: "INVALID_TRANSITION", message: "Неизвестное действие" };
  if (!t.from.includes(bug.status)) {
    return { ok: false, error: "INVALID_TRANSITION", message: "Статус бага изменился. Обновите страницу" };
  }
  if (!t.who(bug, actor)) {
    return { ok: false, error: "FORBIDDEN", message: `Это действие выполняет ${t.whoText}` };
  }
  return { ok: true, transition: t };
}

/**
 * Новый статус после действия.
 * T3 (перепланирование): статус не меняется, но если сменился ответственный
 * в статусах «В работе» или «На доработке», баг возвращается в «Запланирован» (BR-14).
 */
export function nextStatus(
  action: BugAction,
  bug: BugState,
  opts: { newAssigneeId?: string } = {},
): BugStatus {
  switch (action) {
    case "PLAN":
      return "PLANNED";
    case "REPLAN": {
      const assigneeChanged = opts.newAssigneeId !== undefined && opts.newAssigneeId !== bug.assigneeId;
      return assigneeChanged ? "PLANNED" : bug.status;
    }
    case "REJECT":
      return "REJECTED";
    case "TAKE":
      return "IN_PROGRESS";
    case "SUBMIT":
      return "IN_REVIEW";
    case "CLOSE":
      return "CLOSED";
    case "RETURN":
      return "RETURNED";
    default:
      return bug.status; // COMMENT, ADD_ATTACHMENT статус не меняют
  }
}
