import type { EntityManager } from "typeorm";
import { database } from "../db/database.js";
import { AccessPolicy, type StageBugAction } from "../domain/accessPolicy.js";
import type { Bug } from "../models/bug.js";
import { bugWorkflow } from "../domain/bugWorkflow.js";
import type { EventType, NotificationType } from "../domain/enums.js";
import { ApiError, forbidden, notFound, validationError } from "../http/errors.js";
import * as bugs from "../repositories/bugRepository.js";
import { notifyRecipients } from "../repositories/notificationRepository.js";
import * as projects from "../repositories/projectRepository.js";
import { saveAttachments } from "./attachments.js";
import { type Upload } from "../storage/postgresFileStorage.js";
import { toDetails } from "./bugService.js";
import { stageCommands } from "./bugCommands.js";

type ActionOutcome = {
  event: EventType;
  details: string;
  notifications?: readonly { type: NotificationType; text: string; recipients: readonly (string | null)[] }[];
};

export type ExecuteBugCommand = (
  db: EntityManager,
  bug: Bug,
  fields: Record<string, unknown>,
  actorId: string,
) => ActionOutcome | Promise<ActionOutcome>;

const versionConflict = () => new ApiError("INVALID_TRANSITION", "Статус или версия бага изменились. Обновите страницу");

export async function executeBugAction(
  userId: string,
  id: number,
  action: StageBugAction,
  fields: Record<string, unknown>,
  files: Upload[] = [],
) {
  if (files.length && action !== "RETURN") throw validationError({ attachments: "Файлы доступны при возврате на доработку" });
  const version = fields.version;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0 || version > 2147483647) {
    throw validationError({ version: "Укажите актуальную версию бага" });
  }
  return database.transaction(async (tx) => {
    const projectId = await bugs.findBugProjectId(tx, id);
    const project = projectId && await projects.findProjectById(tx, projectId, true);
    if (!project) throw notFound("Баг не найден");
    const actor = await projects.findMembership(tx, project.id, userId, true);
    if (!actor || !AccessPolicy.canStartBugAction(actor, project, action)) throw forbidden("Недостаточно прав для действия с багом");
    const bug = await bugs.findBugById(tx, id, true);
    if (!bug || bug.projectId !== project.id) throw notFound("Баг не найден");
    if (bug.version !== version) throw versionConflict();
    if ((action === "TAKE" || action === "SUBMIT") && !AccessPolicy.canTakeBug(actor, bug.assigneeId)) throw forbidden("Вы не ответственный за этот баг");
    const previousStatus = bug.status;
    const result = await bugWorkflow.perform(bug, action, actor, (subject) => stageCommands[action](tx, subject, fields, userId));
    if (!result.ok) throw new ApiError(result.error, result.message);
    const { outcome } = result;
    if (!await bugs.updateBugAtVersion(tx, bug)) throw versionConflict();
    await bugs.insertEvent(tx, {
      bugId: id,
      authorId: userId,
      type: outcome.event,
      fromStatus: previousStatus,
      toStatus: bug.status,
      details: outcome.details,
    });
    await saveAttachments(tx, id, userId, files);
    for (const { type, text, recipients } of outcome.notifications ?? []) {
      await notifyRecipients(tx, userId, recipients, { type, text, bugId: id, projectId: bug.projectId });
    }
    return toDetails(tx, (await bugs.findBugById(tx, id))!, actor);
  });
}
