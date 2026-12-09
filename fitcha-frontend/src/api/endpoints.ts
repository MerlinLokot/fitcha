import { api } from "./client";
import type {
  BugDetails,
  BugComment,
  BugCommand,
  BugEvent,
  BugListItem,
  Me,
  NewBug,
  NotificationEntry,
  Page,
  ProjectDetails,
  PlanningOptions,
  Registration,
} from "./types";

export const getMe = () => api<Me>("/me");
export const signIn = (email: string, password: string) =>
  api<void>("/auth/login", { method: "POST", body: { email, password } });
export const signOut = () => api<void>("/auth/logout", { method: "POST" });
export const signUp = (body: Registration) => api<void>("/auth/register", { method: "POST", body });

export const getProject = (id: string) => api<ProjectDetails>(`/projects/${id}`);

export const listBugs = (params: URLSearchParams) => api<Page<BugListItem>>(`/bugs?${params}`);
export const getBug = (id: string) => api<BugDetails>(`/bugs/${id}`);
export const getComments = (id: number) => api<BugComment[]>(`/bugs/${id}/comments`);
export const addComment = (id: number, text: string) =>
  api<BugComment>(`/bugs/${id}/comments`, { method: "POST", body: { text } });
export const getBugHistory = (id: string) => api<BugEvent[]>(`/bugs/${id}/history`);
export const getPlanningOptions = (id: number) => api<PlanningOptions>(`/bugs/${id}/planning-options`);
function withFiles(fields: object, files: File[]) {
  if (!files.length) return fields;
  const data = new FormData();
  data.set("fields", JSON.stringify(fields));
  for (const file of files) data.append("files", file);
  return data;
}

export const attachFiles = (id: number, files: File[]) =>
  api<BugDetails>(`/bugs/${id}/attachments`, { method: "POST", body: withFiles({}, files) });
export const runBugAction = (id: number, body: BugCommand, files: File[] = []) =>
  api<BugDetails>(`/bugs/${id}/actions`, { method: "POST", body: withFiles(body, files) });
export const getNotifications = () => api<{ items: NotificationEntry[]; unread: number }>("/notifications");
export const readNotification = (id: number) => api<void>(`/notifications/${id}/read`, { method: "POST" });
export const readAllNotifications = () => api<void>("/notifications/read-all", { method: "POST" });

export function createBug(form: NewBug, files: File[] = []) {
  const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
  return api<BugDetails>("/bugs", { method: "POST", body: withFiles(body, files) });
}

export const listProjects = (includeArchived: boolean) =>
  api<(Me["projects"][number] & { openBugs: number })[]>(`/projects?includeArchived=${includeArchived}`);
export const createProject = (body: { name: string; description: string; repositoryUrl: string }) =>
  api<{ id: string }>("/projects", { method: "POST", body });
export const changeProject = (path: string, method: "POST" | "PATCH" | "DELETE", body?: Record<string, unknown>) =>
  api<void>(`/projects/${path}`, { method, body });
