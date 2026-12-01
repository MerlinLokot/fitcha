export const ROLES = ["MANAGER", "DEVELOPER", "TESTER"] as const;
export type Role = (typeof ROLES)[number];

export const PROJECT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const BUG_STATUSES = [
  "NEW",
  "PLANNED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "RETURNED",
  "CLOSED",
  "REJECTED",
] as const;
export type BugStatus = (typeof BUG_STATUSES)[number];

export const BUG_ACTIONS = [
  "PLAN",
  "REPLAN",
  "REJECT",
  "TAKE",
  "SUBMIT",
  "CLOSE",
  "RETURN",
  "COMMENT",
  "ADD_ATTACHMENT",
] as const;
export type BugAction = (typeof BUG_ACTIONS)[number];

export const EVENT_TYPES = [
  "CREATED",
  "PLANNED",
  "REPLANNED",
  "REJECTED",
  "TAKEN",
  "SUBMITTED",
  "RETURNED",
  "CLOSED",
  "COMMENTED",
  "ATTACHMENT_ADDED",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const REJECTION_REASONS = ["DUPLICATE", "CANNOT_REPRODUCE", "NOT_A_BUG", "WONT_FIX"] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export const NOTIFICATION_TYPES = [
  "BUG_CREATED",
  "BUG_ASSIGNED",
  "BUG_UNASSIGNED",
  "PLAN_CHANGED",
  "BUG_REJECTED",
  "BUG_SUBMITTED",
  "BUG_RETURNED",
  "BUG_CLOSED",
  "DEADLINE_OVERDUE",
  "COMMENT_ADDED",
  "MEMBER_ADDED",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
