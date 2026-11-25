import { api } from "./client";
import type {
  BugDetails,
  BugEvent,
  BugListItem,
  Me,
  NewBug,
  Page,
  ProjectDetails,
} from "./types";

export const getMe = () => api<Me>("/me");
export const signIn = (email: string, password: string) =>
  api<void>("/auth/login", { method: "POST", body: { email, password } });
export const signOut = () => api<void>("/auth/logout", { method: "POST" });

export const getProject = (id: string) => api<ProjectDetails>(`/projects/${id}`);

export const listBugs = (params: URLSearchParams) => api<Page<BugListItem>>(`/bugs?${params}`);
export const getBug = (id: string) => api<BugDetails>(`/bugs/${id}`);
export const getBugHistory = (id: string) => api<BugEvent[]>(`/bugs/${id}/history`);

export function createBug(form: NewBug) {
  const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
  return api<BugDetails>("/bugs", { method: "POST", body });
}
