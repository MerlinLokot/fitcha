import { pool } from "../db/pool";
import { canCreateBug, canManage, canView } from "../domain/accessPolicy";
import { forbidden, notFound } from "../http/errors";
import * as projects from "../repositories/projectRepository";
import { countUnread } from "../repositories/notificationRepository";
import { findUserById } from "../repositories/userRepository";

export async function getMe(userId: string) {
  const user = await findUserById(pool, userId);
  const list = await projects.listProjectsForUser(pool, userId, true);
  const canCreateBugs = list.some((p) =>
    canCreateBug({ userId, roles: new Set(p.myRoles) }, p.status),
  );
  return {
    user,
    projects: list.map((p) => ({ id: p.id, name: p.name, status: p.status, myRoles: p.myRoles })),
    canCreateBugs,
    unreadNotifications: await countUnread(pool, userId),
  };
}

export async function listProjects(userId: string, includeArchived: boolean) {
  return projects.listProjectsForUser(pool, userId, includeArchived);
}

export async function getProject(userId: string, projectId: string) {
  const project = await projects.findProjectById(pool, projectId);
  if (!project) throw notFound("ПО не найдено");
  const roles = await projects.findRoles(pool, projectId, userId);
  const me = { userId, roles: new Set(roles) };
  if (!canView(me)) throw forbidden("Вы не участник этого ПО");
  return {
    ...project,
    myRoles: roles,
    canCreateBugs: canCreateBug(me, project.status),
    canManage: canManage(me, project.status),
    members: await projects.listMembers(pool, projectId),
    releases: await projects.listReleases(pool, projectId),
  };
}
