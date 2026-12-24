import type { EntityManager } from "typeorm";
import type { BugDraft } from "../domain/bugDraft.js";
import type { BugStatus, EventType, Priority } from "../domain/enums.js";
import { Bug } from "../models/bug.js";
import { CommitLink } from "../models/commitLink.js";
import { BugEvent } from "../models/bugEvent.js";
import { ProjectMember, ProjectMemberRole } from "../models/projectMember.js";

function bugWithListRelations(db: EntityManager) {
  return db.createQueryBuilder(Bug, "bug")
    .innerJoinAndSelect("bug.project", "project")
    .leftJoinAndSelect("bug.assignee", "assignee")
    .leftJoinAndSelect("bug.foundIn", "found");
}

export function findBugById(db: EntityManager, id: number, lock = false) {
  const query = bugWithListRelations(db)
    .innerJoinAndSelect("bug.author", "author")
    .leftJoinAndSelect("bug.fixedIn", "fixed")
    .where("bug.id = :id", { id });
  if (lock) query.setLock("for_no_key_update", undefined, ["bug"]);
  return query.getOne();
}

export async function findBugProjectId(db: EntityManager, id: number) {
  const bug = await db.findOne(Bug, { select: { projectId: true }, where: { id } });
  return bug?.projectId ?? null;
}

export async function updateBugAtVersion(db: EntityManager, bug: Bug) {
  const { id, version, status, assigneeId, deadline, priority, planningBasis, rejectionReason, duplicateOfId } = bug;
  const result = await db.update(Bug, { id, version }, {
    status, assigneeId, deadline, priority, planningBasis, rejectionReason, duplicateOfId,
    version: () => "version + 1",
    fixedInReleaseId: bug.fixedInReleaseId,
    closedAt: bug.closedAt,
    returnCount: bug.returnCount,
    updatedAt: () => "now()",
  });
  return result.affected === 1;
}

export async function insertBug(db: EntityManager, draft: BugDraft, authorId: string): Promise<number> {
  const result = await db.insert(Bug, { ...draft, authorId });
  return result.identifiers[0].id;
}

export async function insertEvent(db: EntityManager, event: {
  bugId: number;
  authorId: string;
  type: EventType;
  fromStatus?: BugStatus | null;
  toStatus?: BugStatus | null;
  details?: string | null;
}) {
  await db.insert(BugEvent, event);
}

export function listCommitLinks(db: EntityManager, bugId: number) {
  return db.find(CommitLink, { where: { bugId }, order: { id: "ASC" } });
}

export function listEvents(db: EntityManager, bugId: number) {
  return db.find(BugEvent, {
    where: { bugId },
    relations: { author: true },
    order: { createdAt: "ASC", id: "ASC" },
  });
}

export type BugFilters = {
  userId: string;
  today: string;
  projectId?: string;
  statuses?: BugStatus[];
  priorities?: Priority[];
  assignee?: string;
  authorMe?: boolean;
  awaitingReview?: boolean;
  overdue?: boolean;
  q?: string;
  sort: "deadline" | "priority" | "created" | "number";
  order: "asc" | "desc";
  page: number;
  size: number;
};

const sortColumns = {
  deadline: "bug.deadline",
  priority: "bug.priority",
  created: "bug.createdAt",
  number: "bug.id",
};

export async function listBugs(db: EntityManager, filters: BugFilters) {
  const { userId, projectId, statuses, priorities, assignee, authorMe, awaitingReview, overdue, q, today } = filters;
  const query = bugWithListRelations(db).innerJoin(
    ProjectMember, "membership", "membership.projectId = bug.projectId AND membership.userId = :userId", { userId },
  );

  if (projectId) query.andWhere("bug.projectId = :projectId", { projectId });
  if (statuses?.length) query.andWhere("bug.status IN (:...statuses)", { statuses });
  if (priorities?.length) query.andWhere("bug.priority IN (:...priorities)", { priorities });
  if (assignee === "none") query.andWhere("bug.assigneeId IS NULL");
  else if (assignee) query.andWhere("bug.assigneeId = :assigneeId", { assigneeId: assignee === "me" ? userId : assignee });
  if (authorMe) query.andWhere("bug.authorId = :userId");
  if (awaitingReview) {
    const tester = query.subQuery().select("1").from(ProjectMemberRole, "assignment")
      .where("assignment.memberId = membership.id AND assignment.role = 'TESTER'").getQuery();
    query.andWhere(`bug.status = 'IN_REVIEW' AND bug.assigneeId IS DISTINCT FROM :userId AND EXISTS ${tester}`);
  }
  if (overdue) {
    query.andWhere("bug.deadline < :today AND bug.status IN ('PLANNED', 'IN_PROGRESS', 'RETURNED')", { today });
  }
  if (q) {
    const number = /^(?:bug-)?(\d+)$/i.exec(q.trim());
    if (number && /^bug-/i.test(q.trim())) query.andWhere("bug.id = :number", { number: Number(number[1]) });
    else if (number) {
      query.andWhere("(bug.id = :number OR bug.title ILIKE :title)", {
        number: Number(number[1]), title: "%" + number[1] + "%",
      });
    }
    else query.andWhere("bug.title ILIKE :title", { title: "%" + q.trim().replace(/[\\%_]/g, "\\$&") + "%" });
  }

  const total = await query.getCount();
  query.orderBy(sortColumns[filters.sort], filters.order === "desc" ? "DESC" : "ASC", "NULLS LAST");
  if (filters.sort !== "number") query.addOrderBy("bug.id", "DESC");
  const items = await query
    .select([
      "bug.id", "bug.title", "bug.projectId", "bug.priority", "bug.status", "bug.deadline", "bug.createdAt",
      "project.id", "project.name", "assignee.id", "assignee.fullName", "found.id", "found.version",
    ])
    .limit(filters.size)
    .offset(filters.page * filters.size)
    .getMany();
  return { items, total };
}
