/**
 * Типы данных API. Повторяют ответы сервера (вкладка «Архитектура и API»)
 * и перечисления МПП. Позже их можно вынести в общий пакет для фронта и бэка.
 */

export type Role = "MANAGER" | "DEVELOPER" | "TESTER";
export type ProjectStatus = "ACTIVE" | "ARCHIVED";
export type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type BugStatus =
  | "NEW"
  | "PLANNED"
  | "IN_PROGRESS"
  | "IN_REVIEW"
  | "RETURNED"
  | "CLOSED"
  | "REJECTED";
export type BugAction =
  | "PLAN"
  | "REPLAN"
  | "REJECT"
  | "TAKE"
  | "SUBMIT"
  | "CLOSE"
  | "RETURN"
  | "COMMENT"
  | "ADD_ATTACHMENT";
export type EventType =
  | "CREATED"
  | "PLANNED"
  | "REPLANNED"
  | "REJECTED"
  | "TAKEN"
  | "SUBMITTED"
  | "RETURNED"
  | "CLOSED"
  | "COMMENTED"
  | "ATTACHMENT_ADDED";
export type RejectionReason = "DUPLICATE" | "CANNOT_REPRODUCE" | "NOT_A_BUG" | "WONT_FIX";

export type UserRef = { id: string; fullName: string };

export type DevUser = UserRef & {
  email: string;
  memberships: { projectName: string; roles: Role[] }[];
};

export type Me = {
  user: UserRef & { email: string };
  projects: { id: string; name: string; status: ProjectStatus; myRoles: Role[] }[];
  canCreateBugs: boolean;
  unreadNotifications: number;
};

export type Release = { id: string; version: string; plannedDate: string | null; status: "PLANNED" | "RELEASED" };

export type ProjectDetails = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  myRoles: Role[];
  canCreateBugs: boolean;
  members: { userId: string; fullName: string; roles: Role[] }[];
  releases: Release[];
};

export type BugListItem = {
  id: number;
  key: string;
  title: string;
  project: { id: string; name: string };
  foundIn: string | null;
  priority: Priority;
  status: BugStatus;
  assignee: UserRef | null;
  deadline: string | null;
  overdue: boolean;
  createdAt: string;
};

export type Page<T> = { items: T[]; page: number; size: number; total: number };

export type BugDetails = {
  id: number;
  key: string;
  version: number;
  project: { id: string; name: string; status: ProjectStatus };
  title: string;
  description: string | null;
  stepsToReproduce: string;
  expectedResult: string;
  actualResult: string;
  environment: string | null;
  status: BugStatus;
  priority: Priority;
  author: UserRef;
  assignee: UserRef | null;
  deadline: string | null;
  overdue: boolean;
  planningBasis: string | null;
  foundIn: { id: string; version: string } | null;
  fixedIn: { id: string; version: string } | null;
  rejectionReason: RejectionReason | null;
  duplicateOf: { id: number; key: string } | null;
  returnCount: number;
  createdAt: string;
  closedAt: string | null;
  myRoles: Role[];
  allowedActions: BugAction[];
};

export type BugEvent = {
  id: number;
  type: EventType;
  fromStatus: BugStatus | null;
  toStatus: BugStatus | null;
  details: string | null;
  createdAt: string;
  authorName: string;
};

/** Поля формы нового бага (BugDraft). */
export type NewBug = {
  projectId: string;
  title: string;
  description: string;
  stepsToReproduce: string;
  expectedResult: string;
  actualResult: string;
  environment: string;
  priority: Priority;
  foundInReleaseId: string;
};
