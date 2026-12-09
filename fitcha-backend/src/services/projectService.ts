import { database } from "../db/database.js";
import { AccessPolicy } from "../domain/accessPolicy.js";
import { forbidden, notFound } from "../http/errors.js";
import type { ProjectMember } from "../models/projectMember.js";
import * as projects from "../repositories/projectRepository.js";
import { countUnread } from "../repositories/notificationRepository.js";
import { findUserById } from "../repositories/userRepository.js";

function projectListItem(member: ProjectMember) {
  const { id, name, status } = member.project;
  return { id, name, status, myRoles: member.roles.length ? member.roles : null };
}

export async function getMe(userId: string) {
  const db = database.manager;
  const [user, list] = await Promise.all([findUserById(db, userId), projects.listProjectsForUser(db, userId, true)]);
  return {
    user: user?.toProfile() ?? null,
    projects: list.map(({ member }) => projectListItem(member)),
    canCreateBugs: list.some(({ member }) => AccessPolicy.canCreateBug(member, member.project)),
    unreadNotifications: user ? await user.unreadCount((id) => countUnread(db, id)) : 0,
  };
}

export async function listProjects(userId: string, includeArchived: boolean) {
  return (await projects.listProjectsForUser(database.manager, userId, includeArchived))
    .map(({ member, openBugs }) => ({ ...projectListItem(member), openBugs }));
}

export async function getProject(userId: string, projectId: string) {
  const db = database.manager;
  const project = await projects.findProjectById(db, projectId);
  if (!project) throw notFound("ПО не найдено");
  const me = await projects.findMembership(db, projectId, userId);
  if (!me || !AccessPolicy.canView(me, projectId)) throw forbidden("Вы не участник этого ПО");

  const [members, releases] = await Promise.all([projects.listMembers(db, projectId), projects.listReleases(db, projectId)]);
  const { id, name, description, repositoryUrl, status, createdAt } = project;
  return {
    id, name, description, repositoryUrl, status, createdAt,
    myRoles: me.roles,
    canCreateBugs: AccessPolicy.canCreateBug(me, project),
    canManage: AccessPolicy.canManage(me, project),
    members,
    releases: releases.map((release) => release.toView()),
  };
}
