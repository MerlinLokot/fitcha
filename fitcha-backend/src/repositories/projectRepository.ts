import type { EntityManager } from "typeorm";
import { Bug } from "../models/bug.js";
import { Project } from "../models/project.js";
import { ProjectMember } from "../models/projectMember.js";
import { Release } from "../models/release.js";

export function findMembership(db: EntityManager, projectId: string, userId: string, lock = false) {
  const query = db.createQueryBuilder(ProjectMember, "member")
    .innerJoinAndSelect("member.roleAssignments", "assignment")
    .innerJoinAndSelect("member.user", "account")
    .where("member.projectId = :projectId AND member.userId = :userId", { projectId, userId })
    .orderBy("assignment.role", "ASC");
  if (lock) query.setLock("pessimistic_read", undefined, ["member", "assignment"]);
  return query.getOne();
}

export function findProjectById(db: EntityManager, id: string, lock = false) {
  return db.findOne(Project, { where: { id }, lock: lock ? { mode: "pessimistic_read" } : undefined });
}

export async function listProjectsForUser(db: EntityManager, userId: string, includeArchived: boolean) {
  const query = db.createQueryBuilder(ProjectMember, "member")
    .innerJoinAndSelect("member.project", "project")
    .leftJoinAndSelect("member.roleAssignments", "assignment")
    .where("member.userId = :userId", { userId });
  if (!includeArchived) query.andWhere("project.status = 'ACTIVE'");

  const { entities, raw } = await query
    .addSelect((subquery) => subquery.select("count(*)::int").from(Bug, "bug")
      .where("bug.projectId = project.id AND bug.status NOT IN ('CLOSED', 'REJECTED')"), "openBugs")
    .orderBy("project.name", "ASC")
    .addOrderBy("assignment.role", "ASC")
    .getRawAndEntities<{ member_id: string; openBugs: number }>();
  const counts = new Map(raw.map((row) => [row.member_id, row.openBugs]));
  return entities.map((member) => ({ member, openBugs: counts.get(member.id) ?? 0 }));
}

export function listReleases(db: EntityManager, projectId: string) {
  return db.find(Release, { where: { projectId }, order: { version: "ASC" } });
}

export async function listMembers(db: EntityManager, projectId: string) {
  const members = await db.createQueryBuilder(ProjectMember, "member")
    .innerJoinAndSelect("member.user", "account")
    .innerJoinAndSelect("member.roleAssignments", "assignment")
    .where("member.projectId = :projectId", { projectId })
    .orderBy("account.fullName", "ASC").addOrderBy("assignment.role", "ASC")
    .getMany();
  return members.map((member) => ({
    userId: member.userId, fullName: member.user.fullName, email: member.user.email, roles: member.roles,
  }));
}

export function listDeveloperLoads(db: EntityManager, projectId: string) {
  return db.createQueryBuilder(ProjectMember, "member")
    .innerJoin("member.roleAssignments", "assignment", "assignment.role = 'DEVELOPER'")
    .innerJoin("member.user", "account")
    .leftJoin(Bug, "bug", "bug.assigneeId = account.id AND bug.projectId = member.projectId AND bug.status IN ('PLANNED', 'IN_PROGRESS', 'RETURNED')")
    .where("member.projectId = :projectId", { projectId })
    .select("account.id", "id").addSelect("account.fullName", "fullName")
    .addSelect("count(bug.id)::int", "activeAssignments")
    .groupBy("account.id").orderBy("account.fullName", "ASC").addOrderBy("account.id", "ASC")
    .getRawMany<{ id: string; fullName: string; activeAssignments: number }>();
}

export async function findManagerIds(db: EntityManager, projectId: string) {
  const rows = await db.createQueryBuilder(ProjectMember, "member")
    .innerJoin("member.roleAssignments", "assignment", "assignment.role = 'MANAGER'")
    .where("member.projectId = :projectId", { projectId })
    .select("member.userId", "userId")
    .getRawMany<{ userId: string }>();
  return rows.map(({ userId }) => userId);
}

export function findReleaseById(db: EntityManager, id: string, projectId: string) {
  return db.findOne(Release, { where: { id, projectId }, lock: { mode: "pessimistic_read" } });
}
