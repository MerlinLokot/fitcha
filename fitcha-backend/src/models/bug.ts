import type { BugAction, BugStatus, Priority, RejectionReason } from "../domain/enums.js";
import type { CommitLink } from "./commitLink.js";
import type { Project } from "./project.js";
import type { Release } from "./release.js";
import type { User } from "./user.js";

export class Bug {
  declare id: number;
  declare projectId: string;
  declare title: string;
  declare description: string | null;
  declare stepsToReproduce: string;
  declare expectedResult: string;
  declare actualResult: string;
  declare environment: string | null;
  declare priority: Priority;
  declare status: BugStatus;
  declare authorId: string;
  declare assigneeId: string | null;
  declare deadline: string | null;
  declare planningBasis: string | null;
  declare foundInReleaseId: string | null;
  declare fixedInReleaseId: string | null;
  declare rejectionReason: RejectionReason | null;
  declare duplicateOfId: number | null;
  declare returnCount: number;
  declare version: number;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare closedAt: Date | null;

  declare project: Project;
  declare author: User;
  declare assignee: User | null;
  declare foundIn: Release | null;
  declare fixedIn: Release | null;
  declare commitLinks: CommitLink[];
  declare duplicateOf: Bug | null;

  getKey(): string {
    return Bug.getKey(this.id);
  }

  isFinal(): boolean {
    return Bug.isFinal(this.status);
  }

  isOverdue(today: string): boolean {
    return Bug.isOverdue(this.status, this.deadline, today);
  }

  plan(assignee: User, deadline: string, basis: string, priority = this.priority): void {
    this.status = Bug.statusAfter("PLAN", this);
    this.assignPlan(assignee, deadline, basis, priority);
  }

  replan(assignee: User, deadline: string, basis: string, priority: Priority): void {
    this.status = Bug.statusAfter("REPLAN", this, { newAssigneeId: assignee.id });
    this.assignPlan(assignee, deadline, basis, priority);
  }

  reject(reason: RejectionReason, basis: string, duplicateOfId: number | null = null): void {
    this.status = Bug.statusAfter("REJECT", this);
    this.rejectionReason = reason;
    this.planningBasis = basis;
    this.duplicateOfId = duplicateOfId;
  }

  take(): void {
    this.status = Bug.statusAfter("TAKE", this);
  }

  submit(links: CommitLink[], fixedIn: Release): void {
    this.status = Bug.statusAfter("SUBMIT", this);
    this.commitLinks = links;
    this.fixedIn = fixedIn;
    this.fixedInReleaseId = fixedIn.id;
  }

  close(): void {
    this.status = Bug.statusAfter("CLOSE", this);
    this.closedAt = new Date();
  }

  returnForRework(reason: string): string {
    this.status = Bug.statusAfter("RETURN", this);
    this.returnCount++;
    return reason;
  }

  private assignPlan(assignee: User, deadline: string, basis: string, priority: Priority): void {
    this.assignee = assignee;
    this.assigneeId = assignee.id;
    this.deadline = deadline;
    this.planningBasis = basis;
    this.priority = priority;
  }

  static isFinal(status: BugStatus): boolean {
    return status === "CLOSED" || status === "REJECTED";
  }

  static isOverdue(status: BugStatus, deadline: string | null, today: string): boolean {
    if (!deadline) return false;
    const tracked = status === "PLANNED" || status === "IN_PROGRESS" || status === "RETURNED";
    return tracked && deadline < today;
  }

  static getKey(id: number): string {
    return `BUG-${id}`;
  }

  static statusAfter(
    action: BugAction,
    bug: Pick<Bug, "status" | "assigneeId">,
    opts: { newAssigneeId?: string } = {},
  ): BugStatus {
    switch (action) {
      case "PLAN":
        return "PLANNED";
      case "REPLAN": {
        const assigneeChanged = opts.newAssigneeId !== undefined && opts.newAssigneeId !== bug.assigneeId;
        return assigneeChanged ? "PLANNED" : bug.status;
      }
      case "REJECT":
        return "REJECTED";
      case "TAKE":
        return "IN_PROGRESS";
      case "SUBMIT":
        return "IN_REVIEW";
      case "CLOSE":
        return "CLOSED";
      case "RETURN":
        return "RETURNED";
      default:
        return bug.status;
    }
  }
}
