import type { Role } from "../domain/enums.js";
import type { Project } from "./project.js";
import type { User } from "./user.js";

export class ProjectMember {
  declare id: string;
  declare projectId: string;
  declare userId: string;
  declare addedAt: Date;
  declare project: Project;
  declare user: User;
  declare roleAssignments: ProjectMemberRole[];

  get roles(): Role[] {
    return this.roleAssignments.map((assignment) => assignment.role);
  }

  hasRole(role: Role): boolean {
    return this.roleAssignments.some((assignment) => assignment.role === role);
  }
}

export class ProjectMemberRole {
  declare memberId: string;
  declare role: Role;
  declare member: ProjectMember;
}
