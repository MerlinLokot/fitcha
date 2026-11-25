import type { BugAction, ProjectStatus, Role } from "./enums";

export type Membership = {
  userId: string;
  roles: ReadonlySet<Role>;
};

export function isMember(m: Membership): boolean {
  return m.roles.size > 0;
}

export function canView(m: Membership): boolean {
  return isMember(m);
}

export function canCreateBug(m: Membership, projectStatus: ProjectStatus): boolean {
  return m.roles.has("TESTER") && projectStatus === "ACTIVE";
}

export function canManage(m: Membership, projectStatus: ProjectStatus): boolean {
  return m.roles.has("MANAGER") && projectStatus === "ACTIVE";
}

export type StageBugAction = Extract<BugAction, "PLAN" | "REPLAN" | "REJECT" | "TAKE">;

export function canStartBugAction(m: Membership, projectStatus: ProjectStatus, action: StageBugAction): boolean {
  return action === "TAKE"
    ? projectStatus === "ACTIVE" && m.roles.has("DEVELOPER")
    : canManage(m, projectStatus);
}

export function canTakeBug(m: Membership, assigneeId: string | null): boolean {
  return m.roles.has("DEVELOPER") && m.userId === assigneeId;
}
