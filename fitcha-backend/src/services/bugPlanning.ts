import type { Db } from "../db/pool";
import { planFields } from "../domain/bugActionInput";
import { bugKey, nextStatus } from "../domain/bugWorkflow";
import { validationError } from "../http/errors";
import type { BugRow } from "../repositories/bugRepository";
import { findRoles } from "../repositories/projectRepository";
import { findUserById } from "../repositories/userRepository";
import type { PrepareBugAction } from "./bugActionService";
import { today } from "./clock";

async function validatedPlan(db: Db, bug: BugRow, fields: Record<string, unknown>) {
  const read = planFields(fields, today(), bug.priority);
  if (!read.ok) throw validationError(read.fields);
  const roles = await findRoles(db, bug.projectId, read.plan.assigneeId, true);
  if (!roles.includes("DEVELOPER")) throw validationError({ assigneeId: "Выберите разработчика этого ПО" });
  return read.plan;
}

export const preparePlan: PrepareBugAction = async (db, bug, fields) => {
  const plan = await validatedPlan(db, bug, fields);
  return {
    change: { ...plan, status: nextStatus("PLAN", bug) },
    event: "PLANNED",
    details: plan.planningBasis,
    notifications: [{ type: "BUG_ASSIGNED", recipients: [plan.assigneeId], text: `${bugKey(bug.id)}: вам назначен баг` }],
  };
};

export const prepareReplan: PrepareBugAction = async (db, bug, fields) => {
  const plan = await validatedPlan(db, bug, { assigneeId: bug.assigneeId, deadline: bug.deadline, ...fields });
  const reassigned = plan.assigneeId !== bug.assigneeId;
  if (!reassigned && plan.deadline === bug.deadline && plan.priority === bug.priority) {
    throw validationError({ plan: "Измените ответственного, дедлайн или приоритет" });
  }
  const name = reassigned ? (await findUserById(db, plan.assigneeId))!.fullName : bug.assigneeName;
  const details = [
    `Ответственный: ${bug.assigneeName ?? "—"} → ${name ?? "—"}`,
    `Дедлайн: ${bug.deadline ?? "—"} → ${plan.deadline}`,
    `Приоритет: ${bug.priority} → ${plan.priority}`,
    `Основание: ${plan.planningBasis}`,
  ].join("\n");
  const key = bugKey(bug.id);
  return {
    change: { ...plan, status: nextStatus("REPLAN", bug, { newAssigneeId: plan.assigneeId }) },
    event: "REPLANNED",
    details,
    notifications: reassigned ? [
      { type: "BUG_ASSIGNED", recipients: [plan.assigneeId], text: `${key}: вам назначен баг` },
      { type: "BUG_UNASSIGNED", recipients: [bug.assigneeId], text: `${key}: вам больше не назначен этот баг` },
    ] : [
      { type: "PLAN_CHANGED", recipients: [plan.assigneeId], text: `${key}: изменился план исправления` },
    ],
  };
};
