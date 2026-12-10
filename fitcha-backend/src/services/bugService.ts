import type { EntityManager } from "typeorm";
import { database } from "../db/database.js";
import { AccessPolicy } from "../domain/accessPolicy.js";
import { Bug } from "../models/bug.js";
import type { ProjectMember } from "../models/projectMember.js";
import { bodyFields, text } from "../domain/projectInput.js";
import { Comment } from "../models/comment.js";
import { validateBugDraft } from "../domain/bugDraft.js";
import { bugWorkflow } from "../domain/bugWorkflow.js";
import { forbidden, notFound, validationError } from "../http/errors.js";
import * as bugs from "../repositories/bugRepository.js";
import * as projects from "../repositories/projectRepository.js";
import { notifyRecipients } from "../repositories/notificationRepository.js";
import { saveAttachments } from "./attachments.js";
import { PostgresFileStorage, type Upload } from "../storage/postgresFileStorage.js";
import { today } from "./clock.js";
import { isStageCommand } from "./bugCommands.js";

function assigneeView(bug: Bug) {
  return bug.assignee && { id: bug.assignee.id, fullName: bug.assignee.fullName };
}

function releaseView(release: Bug["foundIn"]) {
  return release && { id: release.id, version: release.version };
}

export async function toDetails(db: EntityManager, bug: Bug, me: ProjectMember) {
  const links = await bugs.listCommitLinks(db, bug.id);
  const attachments = await new PostgresFileStorage(db).list(bug.id);

  return {
    id: bug.id,
    key: bug.getKey(),
    version: bug.version,
    project: { id: bug.projectId, name: bug.project.name, status: bug.project.status },
    title: bug.title,
    description: bug.description,
    stepsToReproduce: bug.stepsToReproduce,
    expectedResult: bug.expectedResult,
    actualResult: bug.actualResult,
    environment: bug.environment,
    status: bug.status,
    priority: bug.priority,
    author: { id: bug.authorId, fullName: bug.author.fullName },
    assignee: assigneeView(bug),
    deadline: bug.deadline,
    overdue: bug.isOverdue(today()),
    planningBasis: bug.planningBasis,
    foundIn: releaseView(bug.foundIn),
    fixedIn: releaseView(bug.fixedIn),
    canAttach: AccessPolicy.can(me, "ADD_ATTACHMENT", bug),
    attachments: attachments.map((attachment) => attachment.toView()),
    links: links.map(({ id, url, type, label }) => ({ id, url, type, label })),
    rejectionReason: bug.rejectionReason,
    duplicateOf: bug.duplicateOfId ? { id: bug.duplicateOfId, key: Bug.getKey(bug.duplicateOfId) } : null,
    returnCount: bug.returnCount,
    createdAt: bug.createdAt,
    updatedAt: bug.updatedAt,
    closedAt: bug.closedAt,
    myRoles: me.roles,
    allowedActions: [...bugWorkflow.allowedActions(bug, me)].filter(isStageCommand),
  };
}

export async function createBug(userId: string, body: unknown, files: Upload[] = []) {
  const result = validateBugDraft(body);
  if (!result.ok) throw validationError(result.fields);
  const draft = result.draft;

  return database.transaction(async (tx) => {
    const project = await projects.findProjectById(tx, draft.projectId, true);
    const me = project && await projects.findMembership(tx, project.id, userId, true);
    if (!project || !me || !AccessPolicy.canCreateBug(me, project)) {
      throw forbidden("Нет прав на создание бага в этом ПО");
    }
    if (draft.foundInReleaseId) {
      const release = await projects.findReleaseById(tx, draft.foundInReleaseId, project.id);
      if (!release) throw validationError({ foundInReleaseId: "Релиз не из этого ПО" });
    }
    const id = await bugs.insertBug(tx, draft, userId);
    await bugs.insertEvent(tx, { bugId: id, authorId: userId, type: "CREATED", toStatus: "NEW" });

    await saveAttachments(tx, id, userId, files);
    const text = `${me.user.fullName} создал(а) ${Bug.getKey(id)} «${draft.title}» в ${project.name}`;
    await notifyRecipients(tx, userId, await projects.findManagerIds(tx, project.id), {
      type: "BUG_CREATED",
      text,
      bugId: id,
      projectId: project.id,
    });
    return toDetails(tx, (await bugs.findBugById(tx, id))!, me);
  });
}

async function getVisibleBug(userId: string, id: number) {
  const bug = await bugs.findBugById(database.manager, id);
  if (!bug) throw notFound("Баг не найден");
  const me = await projects.findMembership(database.manager, bug.projectId, userId);
  if (!me || !AccessPolicy.canView(me, bug.projectId)) throw forbidden("Нет доступа к этому багу");
  return { bug, me };
}

export async function getBug(userId: string, id: number) {
  const { bug, me } = await getVisibleBug(userId, id);
  return toDetails(database.manager, bug, me);
}

export async function getHistory(userId: string, id: number) {
  await getVisibleBug(userId, id);
  return (await bugs.listEvents(database.manager, id)).map((event) => event.toView());
}

export async function getComments(userId: string, id: number) {
  await getVisibleBug(userId, id);
  const items = await database.manager.find(Comment, {
    where: { bugId: id }, relations: { author: true }, order: { createdAt: "ASC", id: "ASC" },
  });
  return items.map((item) => item.toView());
}

export async function addComment(userId: string, id: number, body: unknown) {
  const commentText = text(bodyFields(body).text);
  if (!commentText || commentText.length > 2000) throw validationError({ text: "Введите комментарий от 1 до 2000 символов" });
  return database.transaction(async (db) => {
    const { actor, bug, projectId } = await lockWritableBug(db, userId, id);
    if (!AccessPolicy.can(actor, "COMMENT", bug)) throw forbidden("Нет прав на комментарий");
    const comment = db.create(Comment, { bugId: id, authorId: userId, text: commentText });
    await db.save(comment);
    comment.author = actor.user;
    await notifyRecipients(db, userId, [bug.authorId, bug.assigneeId], {
      projectId, bugId: id, type: "COMMENT_ADDED", text: `${actor.user.fullName} прокомментировал(а) ${bug.getKey()}`,
    });
    return comment.toView();
  });
}

async function lockWritableBug(db: EntityManager, userId: string, id: number) {
  const projectId = await bugs.findBugProjectId(db, id);
  if (!projectId) throw notFound("Баг не найден");
  const project = await projects.findProjectById(db, projectId, true);
  const actor = await projects.findMembership(db, projectId, userId, true);
  if (!project?.isActive() || !actor) throw forbidden("Действие доступно участникам активного ПО");
  const bug = await bugs.findBugById(db, id, true);
  if (!bug || bug.projectId !== projectId) throw notFound("Баг не найден");
  return { actor, bug, projectId };
}

export async function attachFiles(userId: string, id: number, files: Upload[]) {
  if (!files.length) throw validationError({ attachments: "Выберите файл" });
  return database.transaction(async (db) => {
    const { bug, actor } = await lockWritableBug(db, userId, id);
    if (!AccessPolicy.can(actor, "ADD_ATTACHMENT", bug)) throw forbidden("Баг завершён");
    await saveAttachments(db, id, userId, files);
    return toDetails(db, bug, actor);
  });
}

export async function downloadFile(userId: string, bugId: number, fileId: number) {
  await getVisibleBug(userId, bugId);
  const file = await new PostgresFileStorage(database.manager).load(bugId, fileId);
  if (!file) throw notFound("Вложение не найдено");
  return file;
}

export async function getPlanningOptions(userId: string, id: number) {
  const bug = await bugs.findBugById(database.manager, id);
  if (!bug) throw notFound("Баг не найден");
  const me = await projects.findMembership(database.manager, bug.projectId, userId);
  if (!me || !AccessPolicy.canManage(me, bug.project)) throw forbidden("Недостаточно прав для планирования");
  return { developers: await projects.listDeveloperLoads(database.manager, bug.projectId), today: today() };
}

export async function listBugs(filters: Omit<bugs.BugFilters, "today">) {
  const t = today();
  const { items, total } = await bugs.listBugs(database.manager, { ...filters, today: t });
  return {
    items: items.map((bug) => ({
      id: bug.id,
      key: bug.getKey(),
      title: bug.title,
      project: { id: bug.projectId, name: bug.project.name },
      foundIn: bug.foundIn?.version ?? null,
      priority: bug.priority,
      status: bug.status,
      assignee: assigneeView(bug),
      deadline: bug.deadline,
      overdue: bug.isOverdue(t),
      createdAt: bug.createdAt,
    })),
    page: filters.page,
    size: filters.size,
    total,
  };
}
