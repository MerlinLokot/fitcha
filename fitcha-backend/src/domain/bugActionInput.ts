import type { FieldErrors } from "./bugDraft.js";
import { PRIORITIES, REJECTION_REASONS, type Priority, type RejectionReason } from "./enums.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readBasis(value: unknown, fields: FieldErrors): string {
  const basis = typeof value === "string" ? value.trim() : "";
  const length = [...basis].length;
  if (length < 10 || length > 1000 || basis.includes("\0")) {
    fields.planningBasis = "Введите основание от 10 до 1000 символов";
  }
  return basis;
}

function validDate(value: string): boolean {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function planFields(input: Record<string, unknown>, today: string, currentPriority: Priority) {
  const fields: FieldErrors = {};
  const assigneeId = typeof input.assigneeId === "string" ? input.assigneeId.trim().toLowerCase() : "";
  const deadline = typeof input.deadline === "string" ? input.deadline : "";
  const planningBasis = readBasis(input.planningBasis, fields);
  const priority = input.priority === undefined ? currentPriority : input.priority as Priority;
  if (!uuid.test(assigneeId)) fields.assigneeId = "Выберите разработчика этого ПО";
  if (!validDate(deadline) || deadline < today) fields.deadline = "Укажите дату не раньше сегодняшней";
  if (!PRIORITIES.includes(priority)) fields.priority = "Выберите приоритет из списка";
  return Object.keys(fields).length
    ? { ok: false as const, fields }
    : { ok: true as const, plan: { assigneeId, deadline, priority, planningBasis } };
}

export function parseBugId(value: unknown): number | null {
  const match = typeof value === "string" ? /^(?:BUG-)?([0-9]+)$/i.exec(value.trim()) : null;
  const id = typeof value === "number" ? value : Number(match?.[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function rejectionFields(input: Record<string, unknown>) {
  const fields: FieldErrors = {};
  const rejectionReason = input.rejectionReason as RejectionReason;
  if (!REJECTION_REASONS.includes(rejectionReason)) fields.rejectionReason = "Выберите причину отклонения";
  const planningBasis = readBasis(input.planningBasis, fields);
  const duplicateOfId = rejectionReason === "DUPLICATE" ? parseBugId(input.duplicateOfId) : null;
  if (rejectionReason === "DUPLICATE" && duplicateOfId === null) {
    fields.duplicateOfId = "Укажите номер исходного бага";
  }
  return Object.keys(fields).length
    ? { ok: false as const, fields }
    : { ok: true as const, rejection: { rejectionReason, planningBasis, duplicateOfId } };
}
