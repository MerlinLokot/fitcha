import { rejectionFields } from "../domain/bugActionInput";
import { bugKey, nextStatus } from "../domain/bugWorkflow";
import { validationError } from "../http/errors";
import { findBugProjectId } from "../repositories/bugRepository";
import type { PrepareBugAction } from "./bugActionService";

export const prepareReject: PrepareBugAction = async (db, bug, fields) => {
  const read = rejectionFields(fields);
  if (!read.ok) throw validationError(read.fields);
  const { duplicateOfId, rejectionReason, planningBasis } = read.rejection;
  if (duplicateOfId !== null &&
      (duplicateOfId === bug.id || await findBugProjectId(db, duplicateOfId) !== bug.projectId)) {
    throw validationError({ duplicateOfId: "Укажите другой существующий баг этого ПО" });
  }
  const key = bugKey(bug.id);
  const details = duplicateOfId === null ? planningBasis : `Дубликат ${bugKey(duplicateOfId)}\n${planningBasis}`;
  return {
    change: { rejectionReason, planningBasis, duplicateOfId, status: nextStatus("REJECT", bug) },
    event: "REJECTED",
    details,
    notifications: [{ type: "BUG_REJECTED", recipients: [bug.authorId, bug.assigneeId], text: `${key}: баг отклонён` }],
  };
};
