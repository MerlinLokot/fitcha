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

export type Registration = { fullName: string; email: string; password: string; confirmPassword: string };

export type BugCommand = { version: number } & (
  | { action: "PLAN" | "REPLAN"; assigneeId: string; deadline: string; priority: string; planningBasis: string }
  | { action: "REJECT"; rejectionReason: RejectionReason; duplicateOfId?: string; planningBasis: string }
  | { action: "TAKE" }
  | { action: "SUBMIT"; links: string[]; releaseId: string; note: string }
  | { action: "CLOSE" | "RETURN"; note: string }
);

export type PlanningOptions = { today: string; developers: (UserRef & { activeAssignments: number })[] };
export type NotificationEntry = { id: number; text: string; read: boolean; bugId: number | null; projectId: string | null; createdAt: string };

export type Release = { id: string; version: string; plannedDate: string | null; status: "PLANNED" | "RELEASED" };

export type ProjectDetails = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  myRoles: Role[];
  canCreateBugs: boolean;
  canManage: boolean;
  repositoryUrl: string | null;
  members: { userId: string; fullName: string; email: string; roles: Role[] }[];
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
  links: { id: number; url: string; type: "COMMIT" | "MERGE_REQUEST"; label: string }[];
  returnCount: number;
  createdAt: string;
  closedAt: string | null;
  myRoles: Role[];
  canAttach: boolean;
  attachments: { id: number; name: string; size: number }[];
  allowedActions: BugAction[];
};

export type BugComment = { id: number; text: string; authorName: string; createdAt: string };

export type BugEvent = {
  id: number;
  type: EventType;
  summary: string;
  fromStatus: BugStatus | null;
  toStatus: BugStatus | null;
  details: string | null;
  createdAt: string;
  authorName: string;
};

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
