import { rejectionFields } from "../domain/bugActionInput.js";
import { Bug } from "../models/bug.js";
import { validationError } from "../http/errors.js";
import { findBugProjectId } from "../repositories/bugRepository.js";
import type { ExecuteBugCommand } from "./bugActionService.js";

export const prepareReject: ExecuteBugCommand = async (db, bug, fields) => {
  const read = rejectionFields(fields);
  if (!read.ok) throw validationError(read.fields);
  const { duplicateOfId, planningBasis } = read.rejection;
  if (duplicateOfId !== null &&
      (duplicateOfId === bug.id || await findBugProjectId(db, duplicateOfId) !== bug.projectId)) {
    throw validationError({ duplicateOfId: "Укажите другой существующий баг этого ПО" });
  }
  const key = bug.getKey();
  const details = duplicateOfId === null ? planningBasis : `Дубликат ${Bug.getKey(duplicateOfId)}\n${planningBasis}`;
  bug.reject(read.rejection.rejectionReason, planningBasis, duplicateOfId);
  return {
    event: "REJECTED",
    details,
    notifications: [{ type: "BUG_REJECTED", recipients: [bug.authorId, bug.assigneeId], text: `${key}: баг отклонён` }],
  };
};
