import type { ProjectStatus, Role } from "./enums";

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
