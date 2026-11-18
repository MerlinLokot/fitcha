/** Все обращения к серверу собраны здесь: компоненты не знают адресов и методов. */
import { api } from "./client";
import type {
  BugDetails,
  BugEvent,
  BugListItem,
  DevUser,
  Me,
  NewBug,
  Page,
  ProjectDetails,
} from "./types";

export const getDevUsers = () => api<DevUser[]>("/dev/users");
export const getMe = () => api<Me>("/me");

export const getProject = (id: string) => api<ProjectDetails>(`/projects/${id}`);

/** Параметры списка багов — те же, что в адресе страницы (URLSearchParams). */
export const listBugs = (params: URLSearchParams) => api<Page<BugListItem>>(`/bugs?${params}`);
export const getBug = (id: string) => api<BugDetails>(`/bugs/${id}`);
export const getBugHistory = (id: string) => api<BugEvent[]>(`/bugs/${id}/history`);

export function createBug(form: NewBug) {
  // Пустые необязательные поля не отправляем
  const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
  return api<BugDetails>("/bugs", { method: "POST", body });
}
