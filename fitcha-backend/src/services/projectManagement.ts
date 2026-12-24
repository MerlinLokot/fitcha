import { Not, type EntityManager } from "typeorm";
import { database } from "../db/database.js";
import { AccessPolicy } from "../domain/accessPolicy.js";
import type { Role } from "../domain/enums.js";
import { bodyFields, memberInput, projectInput, releaseInput } from "../domain/projectInput.js";
import { ApiError, forbidden, notFound, validationError } from "../http/errors.js";
import { Bug } from "../models/bug.js";
import { Project } from "../models/project.js";
import { ProjectMember, ProjectMemberRole } from "../models/projectMember.js";
import { Release, RELEASE_STATUSES, type ReleaseStatus } from "../models/release.js";
import { notifyRecipients } from "../repositories/notificationRepository.js";
import { findMembership } from "../repositories/projectRepository.js";
import { User } from "../models/user.js";

async function manage<T>(userId: string, projectId: string, change: (db: EntityManager, project: Project) => Promise<T>, restoring = false) {
  return database.transaction(async (db) => {
    const project = await db.findOne(Project, { where: { id: projectId }, lock: { mode: "pessimistic_write" } });
    if (!project) throw notFound("ПО не найдено");
    const actor = await findMembership(db, projectId, userId);
    if (!actor || !(restoring ? actor.hasRole("MANAGER") : AccessPolicy.canManage(actor, project))) throw forbidden("Управление доступно менеджеру активного ПО");
    return change(db, project);
  });
}

function requiredProject(body: unknown) {
  const { errors, values } = projectInput(body);
  if (Object.keys(errors).length) throw validationError(errors);
  return values;
}

async function addMembership(db: EntityManager, projectId: string, userId: string, roles: Role[]) {
  const member = await db.save(ProjectMember, db.create(ProjectMember, { projectId, userId }));
  await db.insert(ProjectMemberRole, roles.map((role) => ({ memberId: member.id, role })));
  return member;
}

export async function createProject(userId: string, body: unknown) {
  const values = requiredProject(body);
  return database.transaction(async (db) => {
    const project = await db.save(Project, db.create(Project, values));
    const manager = await addMembership(db, project.id, userId, ["MANAGER"]);
    await db.update(Project, project.id, { projectManagerId: manager.id });
    return { id: project.id };
  });
}

export function editProject(userId: string, projectId: string, body: unknown) {
  return manage(userId, projectId, async (db, project) => {
    await db.update(Project, project.id, requiredProject(body));
  });
}

export function archiveProject(userId: string, projectId: string) {
  return manage(userId, projectId, async (db, project) => {
    project.archive();
    await db.update(Project, project.id, { status: project.status });
  });
}

export function restoreProject(userId: string, projectId: string) {
  return manage(userId, projectId, async (db, project) => {
    if (project.isActive()) throw new ApiError("CONFLICT", "ПО уже активно");
    await db.update(Project, project.id, { status: "ACTIVE" });
  }, true);
}

export function addMember(userId: string, projectId: string, body: unknown) {
  return manage(userId, projectId, async (db, project) => {
    const { email, roles } = memberInput(body);
    if (!email) throw validationError({ email: "Укажите корректный email" });
    if (!roles?.length) throw validationError({ roles: "Выберите хотя бы одну роль" });
    if (roles.includes("MANAGER")) throw validationError({ roles: "Менеджером может быть только создатель ПО" });
    const target = await db.findOneBy(User, { email });
    if (!target) throw notFound("Пользователь не найден");
    if (await db.existsBy(ProjectMember, { projectId, userId: target.id })) throw new ApiError("CONFLICT", "Уже в составе ПО");
    await addMembership(db, projectId, target.id, roles);
    await notifyRecipients(db, userId, [target.id], { projectId, type: "MEMBER_ADDED", text: `Вас добавили в ПО «${project.name}»` });
  });
}

export function changeMember(userId: string, projectId: string, targetId: string, body?: unknown) {
  return manage(userId, projectId, async (db) => {
    const member = await findMembership(db, projectId, targetId);
    if (!member) throw notFound("Участник не найден");
    const isManager = member.hasRole("MANAGER");
    if (body === undefined) {
      if (isManager) throw new ApiError("CONFLICT", "Менеджера нельзя удалить из ПО");
      await db.delete(ProjectMember, member.id);
      return;
    }

    const { roles } = memberInput(body);
    if (!roles || (!isManager && !roles.length)) throw validationError({ roles: "Выберите роли участника" });
    if (!isManager && roles.includes("MANAGER")) {
      throw validationError({ roles: "Менеджером может быть только создатель ПО" });
    }

    const additionalRoles = roles.filter((role) => role !== "MANAGER");
    await db.delete(ProjectMemberRole, { memberId: member.id, role: Not("MANAGER") });
    if (additionalRoles.length) {
      await db.insert(ProjectMemberRole, additionalRoles.map((role) => ({ memberId: member.id, role })));
    }
  });
}

export function addRelease(userId: string, projectId: string, body: unknown) {
  return manage(userId, projectId, async (db) => {
    const { errors, values } = releaseInput(body);
    if (Object.keys(errors).length) throw validationError(errors);
    if (await db.existsBy(Release, { projectId, version: values.version })) {
      throw new ApiError("CONFLICT", "Такая версия уже существует");
    }
    await db.insert(Release, { ...values, projectId });
  });
}

export function changeRelease(userId: string, projectId: string, id: string, body?: unknown) {
  return manage(userId, projectId, async (db) => {
    const release = await db.findOneBy(Release, { id, projectId });
    if (!release) throw notFound("Релиз не найден");
    if (body === undefined) {
      if (await db.exists(Bug, { where: [{ foundInReleaseId: id }, { fixedInReleaseId: id }] })) {
        throw new ApiError("CONFLICT", "К релизу привязаны баги");
      }
      await db.delete(Release, id);
      return;
    }
    const status = bodyFields(body).status as ReleaseStatus;
    if (!RELEASE_STATUSES.includes(status)) throw validationError({ status: "Выберите статус релиза" });
    if (release.status === "RELEASED" && status === "PLANNED") {
      throw new ApiError("CONFLICT", "Выпущенный релиз нельзя вернуть в планирование");
    }
    if (status === "RELEASED") release.markReleased();
    else release.status = status;
    await db.update(Release, id, { status: release.status });
  });
}
