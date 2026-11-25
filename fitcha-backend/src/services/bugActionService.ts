import type { PoolClient } from "pg";
import { inTransaction } from "../db/pool";
import { canStartBugAction, canTakeBug, type StageBugAction } from "../domain/accessPolicy";
import { checkAction } from "../domain/bugWorkflow";
import type { EventType, NotificationType } from "../domain/enums";
import { ApiError, forbidden, notFound, validationError } from "../http/errors";
import * as bugs from "../repositories/bugRepository";
import { notifyRecipients } from "../repositories/notificationRepository";
import * as projects from "../repositories/projectRepository";
import { membership, toDetails } from "./bugService";

type ActionOutcome = {
  change: bugs.BugChange;
  event: EventType;
  details: string;
  notifications?: readonly { type: NotificationType; text: string; recipients: readonly (string | null)[] }[];
};

export type PrepareBugAction = (
  db: PoolClient,
  bug: bugs.BugRow,
  fields: Record<string, unknown>,
) => ActionOutcome | Promise<ActionOutcome>;

const versionConflict = () => new ApiError("INVALID_TRANSITION", "Статус или версия бага изменились. Обновите страницу");

export async function executeBugAction(
  userId: string,
  id: number,
  action: StageBugAction,
  fields: Record<string, unknown>,
  prepare: PrepareBugAction,
) {
  const version = fields.version;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0 || version > 2147483647) {
    throw validationError({ version: "Укажите актуальную версию бага" });
  }
  return inTransaction(async (tx) => {
    const projectId = await bugs.findBugProjectId(tx, id);
    const project = projectId && await projects.findProjectById(tx, projectId, true);
    if (!project) throw notFound("Баг не найден");
    const actor = membership(userId, await projects.findRoles(tx, project.id, userId, true));
    if (!canStartBugAction(actor, project.status, action)) throw forbidden("Недостаточно прав для действия с багом");
    const bug = await bugs.findBugById(tx, id, true);
    if (!bug || bug.projectId !== project.id) throw notFound("Баг не найден");
    if (bug.version !== version) throw versionConflict();
    if (action === "TAKE" && !canTakeBug(actor, bug.assigneeId)) throw forbidden("Вы не ответственный за этот баг");
    const permission = checkAction(bug, actor, action);
    if (!permission.ok) throw new ApiError(permission.error, permission.message);

    const outcome = await prepare(tx, bug, fields);
    if (!await bugs.updateBugAtVersion(tx, bug, outcome.change)) throw versionConflict();
    await bugs.insertEvent(tx, {
      bugId: id,
      authorId: userId,
      type: outcome.event,
      fromStatus: bug.status,
      toStatus: outcome.change.status,
      details: outcome.details,
    });
    for (const { type, text, recipients } of outcome.notifications ?? []) {
      await notifyRecipients(tx, userId, recipients, { type, text, bugId: id, projectId: bug.projectId });
    }
    return toDetails((await bugs.findBugById(tx, id))!, actor);
  });
}
