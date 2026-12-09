import { ROLES, type Role } from "./enums.js";
import { normalizeEmail } from "./userCredentials.js";
import { RELEASE_STATUSES, type ReleaseStatus } from "../models/release.js";

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function bodyFields(body: unknown): Record<string, unknown> {
  return body && typeof body === "object" ? body as Record<string, unknown> : {};
}

export function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function httpUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false;
  try { return Boolean(new URL(value).hostname); } catch { return false; }
}

export function projectInput(body: unknown) {
  const input = bodyFields(body);
  const name = text(input.name);
  const description = text(input.description);
  const repositoryUrl = text(input.repositoryUrl);
  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 100) errors.name = "Название должно содержать от 2 до 100 символов";
  if (description.length > 1000) errors.description = "Описание должно содержать не более 1000 символов";
  if (repositoryUrl && (repositoryUrl.length > 500 || !httpUrl(repositoryUrl) || !repositoryUrl.startsWith("http"))) {
    errors.repositoryUrl = "Укажите ссылку http:// или https:// до 500 символов";
  }
  return { errors, values: { name, description: description || null, repositoryUrl: repositoryUrl || null } };
}

export function memberInput(body: unknown) {
  const input = bodyFields(body);
  const email = normalizeEmail(input.email);
  const roles = Array.isArray(input.roles) ? input.roles : [];
  return {
    email,
    roles: roles.length && roles.every((role) => ROLES.includes(role)) ? [...new Set<Role>(roles)] : [],
  };
}

export function releaseInput(body: unknown) {
  const input = bodyFields(body);
  const version = text(input.version);
  const plannedDate = text(input.plannedDate);
  const status = (input.status ?? "PLANNED") as ReleaseStatus;
  const errors: Record<string, string> = {};
  if (!version || version.length > 20) errors.version = "Укажите версию длиной до 20 символов";
  if (plannedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(plannedDate) || plannedDate.startsWith("0000") ||
      !Number.isFinite(Date.parse(plannedDate)) || new Date(plannedDate).toISOString().slice(0, 10) !== plannedDate)) {
    errors.plannedDate = "Укажите корректную дату";
  }
  if (!RELEASE_STATUSES.includes(status)) errors.status = "Выберите статус релиза";
  return { errors, values: { version, plannedDate: plannedDate || null, status } };
}
