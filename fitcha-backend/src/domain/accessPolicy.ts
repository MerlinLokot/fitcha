import type { Bug } from "../models/bug.js";
import type { BugAction } from "./enums.js";
import type { Project } from "../models/project.js";
import type { ProjectMember } from "../models/projectMember.js";

export type StageBugAction = Extract<BugAction, "PLAN" | "REPLAN" | "REJECT" | "TAKE" | "SUBMIT" | "CLOSE" | "RETURN">;

export class AccessPolicy {
  static canView(actor: ProjectMember | null, projectId: string): boolean {
    return actor !== null && actor.projectId === projectId && actor.roleAssignments.length > 0;
  }

  static canCreateBug(actor: ProjectMember, project: Project): boolean {
    return actor.projectId === project.id && project.isActive() && actor.hasRole("TESTER");
  }

  static canManage(actor: ProjectMember, project: Project): boolean {
    return actor.projectId === project.id && project.isActive() && actor.hasRole("MANAGER");
  }

  static canStartBugAction(actor: ProjectMember, project: Project, action: StageBugAction): boolean {
    if (actor.projectId !== project.id || !project.isActive()) return false;
    if (action === "TAKE" || action === "SUBMIT") return actor.hasRole("DEVELOPER");
    if (action === "CLOSE" || action === "RETURN") return actor.hasRole("TESTER");
    return actor.hasRole("MANAGER");
  }

  static canTakeBug(actor: ProjectMember, assigneeId: string | null): boolean {
    return actor.hasRole("DEVELOPER") && actor.userId === assigneeId;
  }

  static can(actor: ProjectMember, action: BugAction, bug: Bug): boolean {
    if (!AccessPolicy.canView(actor, bug.projectId) || !bug.project.isActive()) return false;
    switch (action) {
      case "PLAN":
      case "REPLAN":
      case "REJECT":
        return AccessPolicy.canManage(actor, bug.project);
      case "TAKE":
        return AccessPolicy.canTakeBug(actor, bug.assigneeId);
      case "SUBMIT":
        return AccessPolicy.canTakeBug(actor, bug.assigneeId);
      case "CLOSE":
      case "RETURN":
        return actor.hasRole("TESTER") && actor.userId !== bug.assigneeId;
      case "COMMENT":
        return true;
      case "ADD_ATTACHMENT":
        return !bug.isFinal();
    }
  }
}
