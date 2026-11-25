import type { Db } from "../db/pool";
import type { BugDraft } from "../domain/bugDraft";
import type {
  BugStatus,
  EventType,
  Priority,
  ProjectStatus,
  RejectionReason,
} from "../domain/enums";

export type BugRow = {
  id: number;
  version: number;
  projectId: string;
  projectName: string;
  projectStatus: ProjectStatus;
  title: string;
  description: string | null;
  stepsToReproduce: string;
  expectedResult: string;
  actualResult: string;
  environment: string | null;
  priority: Priority;
  status: BugStatus;
  authorId: string;
  authorName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  deadline: string | null;
  planningBasis: string | null;
  foundInId: string | null;
  foundInVersion: string | null;
  fixedInId: string | null;
  fixedInVersion: string | null;
  rejectionReason: RejectionReason | null;
  duplicateOfId: number | null;
  returnCount: number;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

const SELECT_BUG = `
  SELECT b.id, b.version,
         p.id AS "projectId", p.name AS "projectName", p.status AS "projectStatus",
         b.title, b.description, b.steps_to_reproduce AS "stepsToReproduce",
         b.expected_result AS "expectedResult", b.actual_result AS "actualResult",
         b.environment, b.priority, b.status,
         au.id AS "authorId", au.full_name AS "authorName",
         asg.id AS "assigneeId", asg.full_name AS "assigneeName",
         b.deadline, b.planning_basis AS "planningBasis",
         fr.id AS "foundInId", fr.version AS "foundInVersion",
         xr.id AS "fixedInId", xr.version AS "fixedInVersion",
         b.rejection_reason AS "rejectionReason", b.duplicate_of_id AS "duplicateOfId",
         b.return_count AS "returnCount",
         b.created_at AS "createdAt", b.updated_at AS "updatedAt", b.closed_at AS "closedAt"
  FROM bugs b
  JOIN projects p ON p.id = b.project_id
  JOIN users au ON au.id = b.author_id
  LEFT JOIN users asg ON asg.id = b.assignee_id
  LEFT JOIN releases fr ON fr.id = b.found_in_release_id
  LEFT JOIN releases xr ON xr.id = b.fixed_in_release_id`;

export async function findBugById(db: Db, id: number, lock = false): Promise<BugRow | null> {
  const { rows } = await db.query<BugRow>(`${SELECT_BUG} WHERE b.id = $1 ${lock ? "FOR NO KEY UPDATE OF b" : ""}`, [id]);
  return rows[0] ?? null;
}

export async function findBugProjectId(db: Db, id: number): Promise<string | null> {
  const { rows } = await db.query<{ project_id: string }>("SELECT project_id FROM bugs WHERE id = $1", [id]);
  return rows[0]?.project_id ?? null;
}

export type BugChange = Pick<BugRow, "status"> & Partial<Pick<
  BugRow, "assigneeId" | "deadline" | "priority" | "planningBasis" | "rejectionReason" | "duplicateOfId"
>>;

export async function updateBugAtVersion(db: Db, bug: BugRow, change: BugChange) {
  const next = { ...bug, ...change };
  const { rowCount } = await db.query(
    `UPDATE bugs
     SET status = $3, assignee_id = $4, deadline = $5, priority = $6, planning_basis = $7,
         rejection_reason = $8, duplicate_of_id = $9, version = version + 1, updated_at = now()
     WHERE id = $1 AND version = $2`,
    [bug.id, bug.version, next.status, next.assigneeId, next.deadline, next.priority, next.planningBasis, next.rejectionReason, next.duplicateOfId],
  );
  return rowCount === 1;
}

export async function insertBug(db: Db, draft: BugDraft, authorId: string): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO bugs (project_id, title, description, steps_to_reproduce, expected_result,
                       actual_result, environment, priority, found_in_release_id, author_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      draft.projectId,
      draft.title,
      draft.description,
      draft.stepsToReproduce,
      draft.expectedResult,
      draft.actualResult,
      draft.environment,
      draft.priority,
      draft.foundInReleaseId,
      authorId,
    ],
  );
  return rows[0].id;
}

export async function insertEvent(
  db: Db,
  e: {
    bugId: number;
    authorId: string;
    type: EventType;
    fromStatus?: BugStatus | null;
    toStatus?: BugStatus | null;
    details?: string | null;
  },
) {
  await db.query(
    `INSERT INTO bug_events (bug_id, author_id, type, from_status, to_status, details)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [e.bugId, e.authorId, e.type, e.fromStatus ?? null, e.toStatus ?? null, e.details ?? null],
  );
}

export async function listEvents(db: Db, bugId: number) {
  const { rows } = await db.query<{
    id: number;
    type: EventType;
    fromStatus: BugStatus | null;
    toStatus: BugStatus | null;
    details: string | null;
    createdAt: string;
    authorId: string;
    authorName: string;
  }>(
    `SELECT e.id, e.type, e.from_status AS "fromStatus", e.to_status AS "toStatus", e.details,
            e.created_at AS "createdAt", u.id AS "authorId", u.full_name AS "authorName"
     FROM bug_events e JOIN users u ON u.id = e.author_id
     WHERE e.bug_id = $1
     ORDER BY e.created_at, e.id`,
    [bugId],
  );
  return rows;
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

export type BugListRow = {
  id: number;
  title: string;
  priority: Priority;
  status: BugStatus;
  deadline: string | null;
  createdAt: string;
  projectId: string;
  projectName: string;
  foundInVersion: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
};

const SORT_SQL: Record<BugFilters["sort"], string> = {
  deadline: "b.deadline",
  priority: "b.priority",
  created: "b.created_at",
  number: "b.id",
};

export async function listBugs(db: Db, f: BugFilters) {
  const params: unknown[] = [f.userId];
  const where: string[] = [];
  const p = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (f.projectId) where.push(`b.project_id = ${p(f.projectId)}`);
  if (f.statuses?.length) where.push(`b.status = ANY(${p(f.statuses)}::bug_status[])`);
  if (f.priorities?.length) where.push(`b.priority = ANY(${p(f.priorities)}::priority[])`);
  if (f.assignee === "me") where.push(`b.assignee_id = $1`);
  else if (f.assignee === "none") where.push(`b.assignee_id IS NULL`);
  else if (f.assignee) where.push(`b.assignee_id = ${p(f.assignee)}`);
  if (f.authorMe) where.push(`b.author_id = $1`);
  if (f.awaitingReview) {
    where.push(`b.status = 'IN_REVIEW' AND b.assignee_id IS DISTINCT FROM $1
      AND EXISTS (SELECT 1 FROM project_member_roles r WHERE r.member_id = me.id AND r.role = 'TESTER')`);
  }
  if (f.overdue) {
    where.push(`b.deadline < ${p(f.today)} AND b.status IN ('PLANNED', 'IN_PROGRESS', 'RETURNED')`);
  }
  if (f.q) {
    const num = /^(?:bug-)?(\d+)$/i.exec(f.q.trim());
    if (num) where.push(`b.id = ${p(Number(num[1]))}`);
    else where.push(`b.title ILIKE ${p("%" + f.q.trim().replace(/[\\%_]/g, "\\$&") + "%")}`);
  }

  const from = `
    FROM bugs b
    JOIN project_members me ON me.project_id = b.project_id AND me.user_id = $1
    JOIN projects pr ON pr.id = b.project_id
    LEFT JOIN releases fr ON fr.id = b.found_in_release_id
    LEFT JOIN users asg ON asg.id = b.assignee_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}`;

  const total = (await db.query<{ total: number }>(`SELECT count(*)::int AS total ${from}`, params))
    .rows[0].total;

  const dir = f.order === "desc" ? "DESC" : "ASC";
  const { rows } = await db.query<BugListRow>(
    `SELECT b.id, b.title, b.priority, b.status, b.deadline, b.created_at AS "createdAt",
            pr.id AS "projectId", pr.name AS "projectName", fr.version AS "foundInVersion",
            asg.id AS "assigneeId", asg.full_name AS "assigneeName"
     ${from}
     ORDER BY ${SORT_SQL[f.sort]} ${dir} NULLS LAST, b.id DESC
     LIMIT ${p(f.size)} OFFSET ${p(f.page * f.size)}`,
    params,
  );
  return { rows, total };
}
