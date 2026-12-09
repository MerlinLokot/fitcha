import type { Role } from "../domain/enums";
import type { Project } from "./project";
import type { User } from "./user";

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

// The roles of a ProjectMember are stored as separate rows in PostgreSQL.
export class ProjectMemberRole {
  declare memberId: string;
  declare role: Role;
  declare member: ProjectMember;
}
