import type { BugAction, BugStatus, ProjectStatus } from "./enums";
import { canTakeBug, isMember, type Membership } from "./accessPolicy";

export type BugState = {
  status: BugStatus;
  assigneeId: string | null;
  projectStatus: ProjectStatus;
};

export type Transition = {
  id: "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8";
  action: BugAction;
  from: readonly BugStatus[];
  who: (bug: BugState, actor: Membership) => boolean;
  whoText: string;
};

const isManager = (_bug: BugState, a: Membership) => a.roles.has("MANAGER");
const isAssignee = (bug: BugState, a: Membership) => isMember(a) && bug.assigneeId === a.userId;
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
  {
    id: "T5", action: "TAKE", from: ["PLANNED"],
    who: (bug, actor) => canTakeBug(actor, bug.assigneeId),
    whoText: "назначенный разработчик",
  },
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
    whoText: "тестировщик, который не назначен ответственным",
  },
  {
    id: "T8",
    action: "RETURN",
    from: ["IN_REVIEW"],
    who: isReviewer,
    whoText: "тестировщик, который не назначен ответственным",
  },
];

export function isFinal(status: BugStatus): boolean {
  return status === "CLOSED" || status === "REJECTED";
}

export function isOverdue(status: BugStatus, deadline: string | null, today: string): boolean {
  if (!deadline) return false;
  const tracked = status === "PLANNED" || status === "IN_PROGRESS" || status === "RETURNED";
  return tracked && deadline < today;
}

export function bugKey(id: number): string {
  return `BUG-${id}`;
}

export function allowedActions(bug: BugState, actor: Membership): BugAction[] {
  if (!isMember(actor)) return [];
  if (bug.projectStatus === "ARCHIVED") return [];

  const result: BugAction[] = TRANSITIONS.filter(
    (t) => t.from.includes(bug.status) && t.who(bug, actor),
  ).map((t) => t.action);

  result.push("COMMENT");
  if (!isFinal(bug.status)) result.push("ADD_ATTACHMENT");
  return result;
}

export type CheckResult =
  | { ok: true; transition: Transition | null }
  | { ok: false; error: "FORBIDDEN" | "INVALID_TRANSITION"; message: string };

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
      ? { ok: false, error: "INVALID_TRANSITION", message: "Баг уже закрыт или отклонён" }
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
      return bug.status;
  }
}
