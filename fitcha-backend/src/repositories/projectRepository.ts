import type { Db } from "../db/pool";
import type { ProjectStatus, Role } from "../domain/enums";

export type ProjectRow = {
  id: string;
  name: string;
  description: string | null;
  repositoryUrl: string | null;
  status: ProjectStatus;
  createdAt: string;
};

export async function findRoles(db: Db, projectId: string, userId: string, lock = false): Promise<Role[]> {
  const { rows } = await db.query<{ role: Role }>(
    `SELECT r.role
     FROM project_members m
     JOIN project_member_roles r ON r.member_id = m.id
     WHERE m.project_id = $1 AND m.user_id = $2
     ORDER BY r.role ${lock ? "FOR SHARE OF m, r" : ""}`,
    [projectId, userId],
  );
  return rows.map((r) => r.role);
}

export async function findProjectById(db: Db, id: string, lock = false): Promise<ProjectRow | null> {
  const { rows } = await db.query<ProjectRow>(
    `SELECT id, name, description, repository_url AS "repositoryUrl", status, created_at AS "createdAt"
     FROM projects WHERE id = $1 ${lock ? "FOR SHARE" : ""}`,
    [id],
  );
  return rows[0] ?? null;
}

export async function listProjectsForUser(db: Db, userId: string, includeArchived: boolean) {
  const { rows } = await db.query<{
    id: string;
    name: string;
    status: ProjectStatus;
    myRoles: Role[];
    openBugs: number;
  }>(
    `SELECT p.id, p.name, p.status,
            (SELECT array_agg(r.role::text ORDER BY r.role) FROM project_member_roles r WHERE r.member_id = m.id) AS "myRoles",
            (SELECT count(*)::int FROM bugs b
              WHERE b.project_id = p.id AND b.status NOT IN ('CLOSED', 'REJECTED')) AS "openBugs"
     FROM projects p
     JOIN project_members m ON m.project_id = p.id AND m.user_id = $1
     WHERE $2::boolean OR p.status = 'ACTIVE'
     ORDER BY p.name`,
    [userId, includeArchived],
  );
  return rows;
}

export async function listReleases(db: Db, projectId: string) {
  const { rows } = await db.query<{
    id: string;
    version: string;
    plannedDate: string | null;
    status: "PLANNED" | "RELEASED";
  }>(
    `SELECT id, version, planned_date AS "plannedDate", status
     FROM releases WHERE project_id = $1 ORDER BY version`,
    [projectId],
  );
  return rows;
}

export async function listMembers(db: Db, projectId: string) {
  const { rows } = await db.query<{ userId: string; fullName: string; roles: Role[] }>(
    `SELECT u.id AS "userId", u.full_name AS "fullName",
            array_agg(r.role::text ORDER BY r.role) AS roles
     FROM project_members m
     JOIN users u ON u.id = m.user_id
     JOIN project_member_roles r ON r.member_id = m.id
     WHERE m.project_id = $1
     GROUP BY u.id
     ORDER BY u.full_name`,
    [projectId],
  );
  return rows;
}

export async function listDeveloperLoads(db: Db, projectId: string) {
  const { rows } = await db.query<{ id: string; fullName: string; activeAssignments: number }>(
    `SELECT u.id, u.full_name AS "fullName", count(b.id)::int AS "activeAssignments"
     FROM project_members m
     JOIN project_member_roles r ON r.member_id = m.id AND r.role = 'DEVELOPER'
     JOIN users u ON u.id = m.user_id
     LEFT JOIN bugs b ON b.assignee_id = u.id AND b.project_id = m.project_id
       AND b.status IN ('PLANNED', 'IN_PROGRESS', 'RETURNED')
     WHERE m.project_id = $1
     GROUP BY u.id ORDER BY u.full_name, u.id`,
    [projectId],
  );
  return rows;
}

export async function findManagerIds(db: Db, projectId: string): Promise<string[]> {
  const { rows } = await db.query<{ userId: string }>(
    `SELECT m.user_id AS "userId"
     FROM project_members m
     JOIN project_member_roles r ON r.member_id = m.id AND r.role = 'MANAGER'
     WHERE m.project_id = $1`,
    [projectId],
  );
  return rows.map((r) => r.userId);
}

export async function releaseBelongsToProject(db: Db, releaseId: string, projectId: string) {
  const { rowCount } = await db.query(`SELECT 1 FROM releases WHERE id = $1 AND project_id = $2 FOR SHARE`, [
    releaseId,
    projectId,
  ]);
  return rowCount === 1;
}
