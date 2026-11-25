import type { Db } from "../db/pool";
import { planFields } from "../domain/bugActionInput";
import { bugKey, nextStatus } from "../domain/bugWorkflow";
import { validationError } from "../http/errors";
import type { BugRow } from "../repositories/bugRepository";
import { findRoles } from "../repositories/projectRepository";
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
