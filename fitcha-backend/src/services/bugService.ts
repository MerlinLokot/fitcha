import { inTransaction, pool } from "../db/pool";
import { canCreateBug, canManage, canView, type Membership } from "../domain/accessPolicy";
import { validateBugDraft } from "../domain/bugDraft";
import { allowedActions, bugKey, isOverdue } from "../domain/bugWorkflow";
import type { Role } from "../domain/enums";
import { forbidden, notFound, validationError } from "../http/errors";
import * as bugs from "../repositories/bugRepository";
import * as projects from "../repositories/projectRepository";
import { notifyRecipients } from "../repositories/notificationRepository";
import { findUserById } from "../repositories/userRepository";
import { today } from "./clock";
import { isStageCommand } from "./bugCommands";

export function membership(userId: string, roles: Role[]): Membership {
  return { userId, roles: new Set(roles) };
}

export function toDetails(b: bugs.BugRow, me: Membership) {
  return {
    id: b.id,
    key: bugKey(b.id),
    version: b.version,
    project: { id: b.projectId, name: b.projectName, status: b.projectStatus },
    title: b.title,
    description: b.description,
    stepsToReproduce: b.stepsToReproduce,
    expectedResult: b.expectedResult,
    actualResult: b.actualResult,
    environment: b.environment,
    status: b.status,
    priority: b.priority,
    author: { id: b.authorId, fullName: b.authorName },
    assignee: b.assigneeId ? { id: b.assigneeId, fullName: b.assigneeName! } : null,
    deadline: b.deadline,
    overdue: isOverdue(b.status, b.deadline, today()),
    planningBasis: b.planningBasis,
    foundIn: b.foundInId ? { id: b.foundInId, version: b.foundInVersion! } : null,
    fixedIn: b.fixedInId ? { id: b.fixedInId, version: b.fixedInVersion! } : null,
    rejectionReason: b.rejectionReason,
    duplicateOf: b.duplicateOfId ? { id: b.duplicateOfId, key: bugKey(b.duplicateOfId) } : null,
    returnCount: b.returnCount,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    closedAt: b.closedAt,
    myRoles: [...me.roles],
    allowedActions: allowedActions(
      { status: b.status, assigneeId: b.assigneeId, projectStatus: b.projectStatus },
      me,
    ).filter(isStageCommand),
  };
}

export async function createBug(userId: string, body: unknown) {
  const result = validateBugDraft(body);
  if (!result.ok) throw validationError(result.fields);
  const draft = result.draft;

  return inTransaction(async (tx) => {
    const project = await projects.findProjectById(tx, draft.projectId, true);
    const roles = project ? await projects.findRoles(tx, project.id, userId, true) : [];
    const me = membership(userId, roles);
    if (!project || !canCreateBug(me, project.status)) {
      throw forbidden("Нет прав на создание бага в этом ПО");
    }
    if (draft.foundInReleaseId && !(await projects.releaseBelongsToProject(tx, draft.foundInReleaseId, project.id))) {
      throw validationError({ foundInReleaseId: "Релиз не из этого ПО" });
    }
    const id = await bugs.insertBug(tx, draft, userId);
    await bugs.insertEvent(tx, { bugId: id, authorId: userId, type: "CREATED", toStatus: "NEW" });

    const author = await findUserById(tx, userId);
    const text = `${author!.fullName} создал(а) ${bugKey(id)} «${draft.title}» в ${project.name}`;
    await notifyRecipients(tx, userId, await projects.findManagerIds(tx, project.id), {
      type: "BUG_CREATED",
      text,
      bugId: id,
      projectId: project.id,
    });
    return toDetails((await bugs.findBugById(tx, id))!, me);
  });
}

export async function getBug(userId: string, id: number) {
  const bug = await bugs.findBugById(pool, id);
  if (!bug) throw notFound("Баг не найден");
  const me = membership(userId, await projects.findRoles(pool, bug.projectId, userId));
  if (!canView(me)) throw forbidden("Нет доступа к этому багу");
  return toDetails(bug, me);
}

export async function getHistory(userId: string, id: number) {
  const bug = await bugs.findBugById(pool, id);
  if (!bug) throw notFound("Баг не найден");
  const me = membership(userId, await projects.findRoles(pool, bug.projectId, userId));
  if (!canView(me)) throw forbidden("Нет доступа к этому багу");
  return bugs.listEvents(pool, id);
}

export async function getPlanningOptions(userId: string, id: number) {
  const bug = await bugs.findBugById(pool, id);
  if (!bug) throw notFound("Баг не найден");
  const me = membership(userId, await projects.findRoles(pool, bug.projectId, userId));
  if (!canManage(me, bug.projectStatus)) throw forbidden("Недостаточно прав для планирования");
  return { developers: await projects.listDeveloperLoads(pool, bug.projectId), today: today() };
}

export async function listBugs(filters: Omit<bugs.BugFilters, "today">) {
  const t = today();
  const { rows, total } = await bugs.listBugs(pool, { ...filters, today: t });
  return {
    items: rows.map((r) => ({
      id: r.id,
      key: bugKey(r.id),
      title: r.title,
      project: { id: r.projectId, name: r.projectName },
      foundIn: r.foundInVersion,
      priority: r.priority,
      status: r.status,
      assignee: r.assigneeId ? { id: r.assigneeId, fullName: r.assigneeName! } : null,
      deadline: r.deadline,
      overdue: isOverdue(r.status, r.deadline, t),
      createdAt: r.createdAt,
    })),
    page: filters.page,
    size: filters.size,
    total,
  };
}
