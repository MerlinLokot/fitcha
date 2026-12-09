import type { EntityManager } from "typeorm";
import { planFields } from "../domain/bugActionInput";
import type { Bug } from "../models/bug";
import { validationError } from "../http/errors";
import { findMembership } from "../repositories/projectRepository";
import type { ExecuteBugCommand } from "./bugActionService";
import { today } from "./clock";

async function validatedPlan(db: EntityManager, bug: Bug, fields: Record<string, unknown>) {
  const read = planFields(fields, today(), bug.priority);
  if (!read.ok) throw validationError(read.fields);
  const member = await findMembership(db, bug.projectId, read.plan.assigneeId, true);
  if (!member?.hasRole("DEVELOPER")) throw validationError({ assigneeId: "Выберите разработчика этого ПО" });
  return { ...read.plan, assignee: member.user };
}

export const preparePlan: ExecuteBugCommand = async (db, bug, fields) => {
  const plan = await validatedPlan(db, bug, fields);
  bug.plan(plan.assignee, plan.deadline, plan.planningBasis, plan.priority);
  return {
    event: "PLANNED",
    details: plan.planningBasis,
    notifications: [{ type: "BUG_ASSIGNED", recipients: [plan.assigneeId], text: `${bug.getKey()}: вам назначен баг` }],
  };
};

export const prepareReplan: ExecuteBugCommand = async (db, bug, fields) => {
  const plan = await validatedPlan(db, bug, { assigneeId: bug.assigneeId, deadline: bug.deadline, ...fields });
  const reassigned = plan.assigneeId !== bug.assigneeId;
  if (!reassigned && plan.deadline === bug.deadline && plan.priority === bug.priority) {
    throw validationError({ plan: "Измените ответственного, дедлайн или приоритет" });
  }
  const name = plan.assignee.fullName;
  const details = [
    `Ответственный: ${bug.assignee?.fullName ?? "—"} → ${name ?? "—"}`,
    `Дедлайн: ${bug.deadline ?? "—"} → ${plan.deadline}`,
    `Приоритет: ${bug.priority} → ${plan.priority}`,
    `Основание: ${plan.planningBasis}`,
  ].join("\n");
  const key = bug.getKey();
  const previousAssignee = bug.assigneeId;
  bug.replan(plan.assignee, plan.deadline, plan.planningBasis, plan.priority);
  return {
    event: "REPLANNED",
    details,
    notifications: reassigned ? [
      { type: "BUG_ASSIGNED", recipients: [plan.assigneeId], text: `${key}: вам назначен баг` },
      { type: "BUG_UNASSIGNED", recipients: [previousAssignee], text: `${key}: вам больше не назначен этот баг` },
    ] : [
      { type: "PLAN_CHANGED", recipients: [plan.assigneeId], text: `${key}: изменился план исправления` },
    ],
  };
};
