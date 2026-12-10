import { EntitySchema, type EntitySchemaColumnOptions } from "typeorm";
import {
  BUG_STATUSES, EVENT_TYPES, NOTIFICATION_TYPES, PRIORITIES, PROJECT_STATUSES, REJECTION_REASONS, ROLES,
} from "../domain/enums.js";
import { LoginAttempt, UserSession } from "../models/auth.js";
import { Bug } from "../models/bug.js";
import { Comment } from "../models/comment.js";
import { CommitLink, LINK_TYPES } from "../models/commitLink.js";
import { BugEvent } from "../models/bugEvent.js";
import { Notification } from "../models/notification.js";
import { Project } from "../models/project.js";
import { ProjectMember, ProjectMemberRole } from "../models/projectMember.js";
import { Release, RELEASE_STATUSES } from "../models/release.js";
import { User } from "../models/user.js";

const uuidId = { type: "uuid", primary: true, generated: "uuid" } satisfies EntitySchemaColumnOptions;
const numericId = { type: "bigint", primary: true, generated: "increment" } satisfies EntitySchemaColumnOptions;
const createdAt = { name: "created_at", type: "timestamptz", default: () => "now()" } satisfies EntitySchemaColumnOptions;

function pgEnum(enumName: string, values: readonly string[]): EntitySchemaColumnOptions {
  return { type: "enum", enumName, enum: [...values] };
}

const UserSchema = new EntitySchema<User>({
  target: User, name: "User", tableName: "users",
  columns: {
    id: uuidId,
    fullName: { name: "full_name", type: "varchar", length: 100 },
    email: { type: "varchar", length: 254, unique: true },
    passwordHash: { name: "password_hash", type: "text", nullable: true, select: false },
    createdAt,
  },
});

const ProjectSchema = new EntitySchema<Project>({
  target: Project, name: "Project", tableName: "projects",
  columns: {
    id: uuidId,
    name: { type: "varchar", length: 100 },
    description: { type: "text", nullable: true },
    projectManagerId: { name: "project_manager_id", type: "uuid", nullable: true },
    repositoryUrl: { name: "repository_url", type: "varchar", length: 500, nullable: true },
    status: { ...pgEnum("project_status", PROJECT_STATUSES), default: "ACTIVE" },
    createdAt,
  },
  relations: {
    projectManager: { type: "many-to-one", target: "ProjectMember", joinColumn: { name: "project_manager_id" } },
    members: { type: "one-to-many", target: "ProjectMember", inverseSide: "project" },
    releases: { type: "one-to-many", target: "Release", inverseSide: "project" },
  },
});

const ProjectMemberSchema = new EntitySchema<ProjectMember>({
  target: ProjectMember, name: "ProjectMember", tableName: "project_members",
  columns: {
    id: uuidId,
    projectId: { name: "project_id", type: "uuid" },
    userId: { name: "user_id", type: "uuid" },
    addedAt: { name: "added_at", type: "timestamptz", default: () => "now()" },
  },
  relations: {
    project: { type: "many-to-one", target: "Project", joinColumn: { name: "project_id" }, nullable: false },
    user: { type: "many-to-one", target: "User", joinColumn: { name: "user_id" }, nullable: false },
    roleAssignments: { type: "one-to-many", target: "ProjectMemberRole", inverseSide: "member" },
  },
});

const ProjectMemberRoleSchema = new EntitySchema<ProjectMemberRole>({
  target: ProjectMemberRole, name: "ProjectMemberRole", tableName: "project_member_roles",
  columns: {
    memberId: { name: "member_id", type: "uuid", primary: true },
    role: { ...pgEnum("role", ROLES), primary: true },
  },
  relations: {
    member: { type: "many-to-one", target: "ProjectMember", joinColumn: { name: "member_id" }, nullable: false },
  },
});

const ReleaseSchema = new EntitySchema<Release>({
  target: Release, name: "Release", tableName: "releases",
  columns: {
    id: uuidId,
    projectId: { name: "project_id", type: "uuid" },
    version: { type: "varchar", length: 20 },
    plannedDate: { name: "planned_date", type: "date", nullable: true },
    status: { ...pgEnum("release_status", RELEASE_STATUSES), default: "PLANNED" },
  },
  relations: {
    project: { type: "many-to-one", target: "Project", joinColumn: { name: "project_id" }, nullable: false },
  },
});

const BugSchema = new EntitySchema<Bug>({
  target: Bug, name: "Bug", tableName: "bugs",
  columns: {
    id: numericId,
    projectId: { name: "project_id", type: "uuid" },
    title: { type: "varchar", length: 150 },
    description: { type: "text", nullable: true },
    stepsToReproduce: { name: "steps_to_reproduce", type: "text" },
    expectedResult: { name: "expected_result", type: "text" },
    actualResult: { name: "actual_result", type: "text" },
    environment: { type: "varchar", length: 255, nullable: true },
    priority: { ...pgEnum("priority", PRIORITIES), default: "MEDIUM" },
    status: { ...pgEnum("bug_status", BUG_STATUSES), default: "NEW" },
    authorId: { name: "author_id", type: "uuid" },
    assigneeId: { name: "assignee_id", type: "uuid", nullable: true },
    deadline: { type: "date", nullable: true },
    planningBasis: { name: "planning_basis", type: "text", nullable: true },
    foundInReleaseId: { name: "found_in_release_id", type: "uuid", nullable: true },
    fixedInReleaseId: { name: "fixed_in_release_id", type: "uuid", nullable: true },
    rejectionReason: { ...pgEnum("rejection_reason", REJECTION_REASONS), name: "rejection_reason", nullable: true },
    duplicateOfId: { name: "duplicate_of_id", type: "bigint", nullable: true },
    returnCount: { name: "return_count", type: "integer", default: 0 },
    version: { type: "integer", default: 0 },
    createdAt,
    updatedAt: { name: "updated_at", type: "timestamptz", default: () => "now()" },
    closedAt: { name: "closed_at", type: "timestamptz", nullable: true },
  },
  relations: {
    project: { type: "many-to-one", target: "Project", joinColumn: { name: "project_id" }, nullable: false },
    author: { type: "many-to-one", target: "User", joinColumn: { name: "author_id" }, nullable: false },
    assignee: { type: "many-to-one", target: "User", joinColumn: { name: "assignee_id" } },
    foundIn: { type: "many-to-one", target: "Release", joinColumn: { name: "found_in_release_id" } },
    fixedIn: { type: "many-to-one", target: "Release", joinColumn: { name: "fixed_in_release_id" } },
    commitLinks: { type: "one-to-many", target: "CommitLink", inverseSide: "bug" },
    duplicateOf: { type: "many-to-one", target: "Bug", joinColumn: { name: "duplicate_of_id" } },
  },
});

const CommitLinkSchema = new EntitySchema<CommitLink>({
  target: CommitLink, name: "CommitLink", tableName: "commit_links",
  columns: {
    id: numericId,
    bugId: { name: "bug_id", type: "bigint" },
    url: { type: "varchar", length: 2000 },
    type: pgEnum("link_type", LINK_TYPES),
    label: { type: "varchar", length: 100 },
    addedById: { name: "added_by", type: "uuid" },
    addedAt: { name: "added_at", type: "timestamptz", default: () => "now()" },
  },
  relations: {
    bug: { type: "many-to-one", target: "Bug", joinColumn: { name: "bug_id" }, nullable: false },
    addedBy: { type: "many-to-one", target: "User", joinColumn: { name: "added_by" }, nullable: false },
  },
});

const BugEventSchema = new EntitySchema<BugEvent>({
  target: BugEvent, name: "BugEvent", tableName: "bug_events",
  columns: {
    id: numericId,
    bugId: { name: "bug_id", type: "bigint" },
    authorId: { name: "author_id", type: "uuid" },
    type: pgEnum("event_type", EVENT_TYPES),
    fromStatus: { ...pgEnum("bug_status", BUG_STATUSES), name: "from_status", nullable: true },
    toStatus: { ...pgEnum("bug_status", BUG_STATUSES), name: "to_status", nullable: true },
    details: { type: "text", nullable: true },
    createdAt,
  },
  relations: {
    author: { type: "many-to-one", target: "User", joinColumn: { name: "author_id" }, nullable: false },
    bug: { type: "many-to-one", target: "Bug", joinColumn: { name: "bug_id" }, nullable: false },
  },
});

const CommentSchema = new EntitySchema<Comment>({
  target: Comment, name: "Comment", tableName: "bug_comments",
  columns: {
    id: numericId,
    bugId: { name: "bug_id", type: "bigint" },
    authorId: { name: "author_id", type: "uuid" },
    text: { type: "text" },
    createdAt,
    editedAt: { name: "edited_at", type: "timestamptz", nullable: true },
  },
  relations: {
    author: { type: "many-to-one", target: "User", joinColumn: { name: "author_id" }, nullable: false },
    bug: { type: "many-to-one", target: "Bug", joinColumn: { name: "bug_id" }, nullable: false },
  },
});

const NotificationSchema = new EntitySchema<Notification>({
  target: Notification, name: "Notification", tableName: "notifications",
  columns: {
    id: numericId,
    recipientId: { name: "recipient_id", type: "uuid" },
    type: pgEnum("notification_type", NOTIFICATION_TYPES),
    text: { type: "varchar", length: 500 },
    read: { type: "boolean", default: false },
    bugId: { name: "bug_id", type: "bigint", nullable: true },
    projectId: { name: "project_id", type: "uuid", nullable: true },
    createdAt,
  },
  relations: {
    recipient: { type: "many-to-one", target: "User", joinColumn: { name: "recipient_id" }, nullable: false },
    bug: { type: "many-to-one", target: "Bug", joinColumn: { name: "bug_id" } },
    project: { type: "many-to-one", target: "Project", joinColumn: { name: "project_id" } },
  },
});

const UserSessionSchema = new EntitySchema<UserSession>({
  target: UserSession, name: "UserSession", tableName: "user_sessions",
  columns: {
    tokenHash: { name: "token_hash", type: "bytea", primary: true },
    userId: { name: "user_id", type: "uuid" },
    createdAt,
    expiresAt: { name: "expires_at", type: "timestamptz" },
  },
  relations: {
    user: { type: "many-to-one", target: "User", joinColumn: { name: "user_id" }, nullable: false },
  },
});

const LoginAttemptSchema = new EntitySchema<LoginAttempt>({
  target: LoginAttempt, name: "LoginAttempt", tableName: "login_attempts",
  columns: {
    emailKey: { name: "email_key", type: "bytea", primary: true },
    windowStart: { name: "window_start", type: "timestamptz" },
    failures: { type: "integer", default: 0 },
    blockedUntil: { name: "blocked_until", type: "timestamptz", nullable: true },
  },
});

export const entitySchemas = [
  UserSchema, ProjectSchema, ProjectMemberSchema, ProjectMemberRoleSchema, ReleaseSchema,
  BugSchema, CommitLinkSchema, BugEventSchema, CommentSchema, NotificationSchema, UserSessionSchema, LoginAttemptSchema,
];
