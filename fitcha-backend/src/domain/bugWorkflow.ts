import { AccessPolicy } from "./accessPolicy.js";
import type { Bug } from "../models/bug.js";
import type { BugAction, BugStatus } from "./enums.js";
import type { ProjectMember } from "../models/projectMember.js";

export type Transition = {
  id: "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8";
  action: BugAction;
  from: readonly BugStatus[];
  whoText: string;
};

export const TRANSITIONS: readonly Transition[] = [
  { id: "T2", action: "PLAN", from: ["NEW"], whoText: "менеджер" },
  {
    id: "T3",
    action: "REPLAN",
    from: ["PLANNED", "IN_PROGRESS", "RETURNED"],
    whoText: "менеджер",
  },
  { id: "T4", action: "REJECT", from: ["NEW", "PLANNED"], whoText: "менеджер" },
  {
    id: "T5", action: "TAKE", from: ["PLANNED"],
    whoText: "назначенный разработчик",
  },
  {
    id: "T6",
    action: "SUBMIT",
    from: ["IN_PROGRESS", "RETURNED"],
    whoText: "ответственный",
  },
  {
    id: "T7",
    action: "CLOSE",
    from: ["IN_REVIEW"],
    whoText: "тестировщик, который не назначен ответственным",
  },
  {
    id: "T8",
    action: "RETURN",
    from: ["IN_REVIEW"],
    whoText: "тестировщик, который не назначен ответственным",
  },
];

export type CheckResult =
  | { ok: true; transition: Transition | null }
  | { ok: false; error: "FORBIDDEN" | "INVALID_TRANSITION"; message: string };

export class BugWorkflow {
  allowedActions(bug: Bug, actor: ProjectMember): Set<BugAction> {
    if (!AccessPolicy.canView(actor, bug.projectId)) return new Set();
    if (!bug.project.isActive()) return new Set();

    const result: BugAction[] = TRANSITIONS.filter(
      (t) => t.from.includes(bug.status) && AccessPolicy.can(actor, t.action, bug),
    ).map((t) => t.action);

    result.push("COMMENT");
    if (!bug.isFinal()) result.push("ADD_ATTACHMENT");
    return new Set(result);
  }

  checkAction(bug: Bug, actor: ProjectMember, action: BugAction): CheckResult {
    if (!AccessPolicy.canView(actor, bug.projectId)) {
      return { ok: false, error: "FORBIDDEN", message: "Вы не участник этого ПО" };
    }
    if (!bug.project.isActive()) {
      return { ok: false, error: "FORBIDDEN", message: "ПО в архиве: баги доступны только для чтения" };
    }
    if (action === "COMMENT") return { ok: true, transition: null };
    if (action === "ADD_ATTACHMENT") {
      return bug.isFinal()
        ? { ok: false, error: "INVALID_TRANSITION", message: "Баг уже закрыт или отклонён" }
        : { ok: true, transition: null };
    }

    const t = TRANSITIONS.find((x) => x.action === action);
    if (!t) return { ok: false, error: "INVALID_TRANSITION", message: "Неизвестное действие" };
    if (!t.from.includes(bug.status)) {
      return { ok: false, error: "INVALID_TRANSITION", message: "Статус бага изменился. Обновите страницу" };
    }
    if (!AccessPolicy.can(actor, t.action, bug)) {
      return { ok: false, error: "FORBIDDEN", message: `Это действие выполняет ${t.whoText}` };
    }
    return { ok: true, transition: t };
  }

  async perform<T>(bug: Bug, action: BugAction, actor: ProjectMember, apply: (bug: Bug) => T | Promise<T>) {
    const permission = this.checkAction(bug, actor, action);
    if (!permission.ok) return permission;
    return { ok: true as const, outcome: await apply(bug) };
  }
}

export const bugWorkflow = new BugWorkflow();
