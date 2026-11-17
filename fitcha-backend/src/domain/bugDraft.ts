/**
 * BugDraft (МПП, часть 2) — объект-параметр «поля нового бага» и их проверка.
 * Ограничения — из словаря данных (таблица Bug). Шаг АД-07:
 * «Проверить права, обязательные поля, длину текста…».
 * Результат проверки — словарь «поле → сообщение», его фронтенд показывает
 * под полями формы (экран Э-05.1).
 */
import { PRIORITIES, type Priority } from "./enums";

export type BugDraft = {
  projectId: string;
  title: string;
  description: string | null;
  stepsToReproduce: string;
  expectedResult: string;
  actualResult: string;
  environment: string | null;
  priority: Priority;
  foundInReleaseId: string | null;
};

export type FieldErrors = Record<string, string>;

export type DraftResult = { ok: true; draft: BugDraft } | { ok: false; fields: FieldErrors };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Обрезает пробелы; пустую строку и не-строку превращает в null. */
function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t === "" ? null : t;
}

function checkLength(
  errors: FieldErrors,
  field: string,
  value: string | null,
  opts: { required: boolean; min?: number; max: number },
) {
  if (value === null) {
    if (opts.required) errors[field] = "Обязательное поле";
    return;
  }
  const len = [...value].length; // считаем символы, а не байты
  if (opts.min !== undefined && len < opts.min) {
    errors[field] = `Не меньше ${opts.min} символов`;
  } else if (len > opts.max) {
    errors[field] = `Не больше ${opts.max} символов`;
  }
}

export function validateBugDraft(input: unknown): DraftResult {
  const body = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const errors: FieldErrors = {};

  const projectId = text(body.projectId);
  if (projectId === null) errors.projectId = "Выберите ПО";
  else if (!UUID.test(projectId)) errors.projectId = "Некорректное ПО";

  const title = text(body.title);
  const description = text(body.description);
  const stepsToReproduce = text(body.stepsToReproduce);
  const expectedResult = text(body.expectedResult);
  const actualResult = text(body.actualResult);
  const environment = text(body.environment);

  checkLength(errors, "title", title, { required: true, min: 5, max: 150 });
  checkLength(errors, "description", description, { required: false, max: 5000 });
  checkLength(errors, "stepsToReproduce", stepsToReproduce, { required: true, max: 5000 });
  checkLength(errors, "expectedResult", expectedResult, { required: true, max: 2000 });
  checkLength(errors, "actualResult", actualResult, { required: true, max: 2000 });
  checkLength(errors, "environment", environment, { required: false, max: 255 });

  // BR-06: по умолчанию «Средний»
  let priority: Priority = "MEDIUM";
  if (body.priority !== undefined && body.priority !== null && body.priority !== "") {
    if (PRIORITIES.includes(body.priority as Priority)) priority = body.priority as Priority;
    else errors.priority = "Выберите приоритет из списка";
  }

  const foundInReleaseId = text(body.foundInReleaseId);
  if (foundInReleaseId !== null && !UUID.test(foundInReleaseId)) {
    errors.foundInReleaseId = "Некорректный релиз";
  }

  if (Object.keys(errors).length > 0) return { ok: false, fields: errors };

  return {
    ok: true,
    draft: {
      projectId: projectId!,
      title: title!,
      description,
      stepsToReproduce: stepsToReproduce!,
      expectedResult: expectedResult!,
      actualResult: actualResult!,
      environment,
      priority,
      foundInReleaseId,
    },
  };
}
