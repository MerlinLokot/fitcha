/**
 * Сервис багов: сценарии UC-03 (просмотр) и UC-07 (создание бага).
 * Сервис соединяет правила (domain) и хранилища (repositories) и решает,
 * что выполняется в одной транзакции. HTTP он не знает.
 */
import { inTransaction, pool } from "../db/pool";
import { canCreateBug, canView, type Membership } from "../domain/accessPolicy";
import { validateBugDraft } from "../domain/bugDraft";
import { allowedActions, bugKey, isOverdue } from "../domain/bugWorkflow";
import type { Role } from "../domain/enums";
import { forbidden, notFound, validationError } from "../http/errors";
import * as bugs from "../repositories/bugRepository";
import * as projects from "../repositories/projectRepository";
import { insertNotification } from "../repositories/notificationRepository";
import { findUserById } from "../repositories/userRepository";
import { today } from "./clock";

function membership(userId: string, roles: Role[]): Membership {
  return { userId, roles: new Set(roles) };
}

/** BugDetails из API: карточка бага + allowedActions для текущего пользователя. */
function toDetails(b: bugs.BugRow, me: Membership) {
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
    ),
  };
}

/**
 * UC-07 «Создать баг» — АД-07 и СД-1.
 * Шаги совпадают с сообщениями диаграммы последовательности СД-1 (:Сервер):
 *  «проверить права и поля»                 → [есть ошибки] «400 / 403: список ошибок»
 *  «сохранить баг, файлы, событие «Создан»» → одной транзакцией (файлы — неделя 3)
 *  «BUG-N»                                  → номер выдаёт база (RETURNING id)
 *  «уведомления N-01 менеджерам ПО»
 *  «201: карточка бага»
 */
export async function createBug(userId: string, body: unknown) {
  // СД-1 «проверить права и поля»: сначала поля (BugDraft) …
  const result = validateBugDraft(body);
  if (!result.ok) throw validationError(result.fields);
  const draft = result.draft;

  // … и права (AccessPolicy, BR-04)
  const project = await projects.findProjectById(pool, draft.projectId);
  const roles = project ? await projects.findRoles(pool, project.id, userId) : [];
  const me = membership(userId, roles);
  if (!project || !canCreateBug(me, project.status)) {
    throw forbidden("Нет прав на создание бага в этом ПО");
  }
  if (draft.foundInReleaseId && !(await projects.releaseBelongsToProject(pool, draft.foundInReleaseId, project.id))) {
    throw validationError({ foundInReleaseId: "Релиз не из этого ПО" });
  }

  // СД-1 [данные верны]: «сохранить баг, файлы, событие «Создан»» и «уведомления N-01» —
  // всё сохраняется вместе или ничего (нефункциональное требование «Целостность»)
  const bugId = await inTransaction(async (tx) => {
    const id = await bugs.insertBug(tx, draft, userId);
    await bugs.insertEvent(tx, { bugId: id, authorId: userId, type: "CREATED", toStatus: "NEW" });

    // N-01 «Создан баг» → менеджерам ПО; автор о своём действии не уведомляется
    const author = await findUserById(tx, userId);
    const text = `${author!.fullName} создал(а) ${bugKey(id)} «${draft.title}» в ${project.name}`;
    for (const managerId of await projects.findManagerIds(tx, project.id)) {
      if (managerId === userId) continue;
      await insertNotification(tx, {
        recipientId: managerId,
        type: "BUG_CREATED",
        text,
        bugId: id,
        projectId: project.id,
      });
    }
    return id;
  });

  // СД-1 «201: карточка бага» → интерфейс открывает Э-06
  return toDetails((await bugs.findBugById(pool, bugId))!, me);
}

/** UC-03: открыть карточку бага (АД-03, ветка «Нажать на строку бага»). */
export async function getBug(userId: string, id: number) {
  const bug = await bugs.findBugById(pool, id);
  if (!bug) throw notFound("Баг не найден");
  const me = membership(userId, await projects.findRoles(pool, bug.projectId, userId));
  if (!canView(me)) throw forbidden("Нет доступа к этому багу"); // АД-03: [не участник]
  return toDetails(bug, me);
}

/** История бага (BugEvent) — вкладка «История» карточки. */
export async function getHistory(userId: string, id: number) {
  const bug = await bugs.findBugById(pool, id);
  if (!bug) throw notFound("Баг не найден");
  const me = membership(userId, await projects.findRoles(pool, bug.projectId, userId));
  if (!canView(me)) throw forbidden("Нет доступа к этому багу");
  return bugs.listEvents(pool, id);
}

/** UC-03: список багов (Э-03). Page<BugListItem> = {items, page, size, total}. */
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
      overdue: isOverdue(r.status, r.deadline, t), // АД-03: «просроченные выделить красным»
      createdAt: r.createdAt,
    })),
    page: filters.page,
    size: filters.size,
    total,
  };
}
