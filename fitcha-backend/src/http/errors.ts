/**
 * Ошибки API. Тело ошибки всегда одно (раздел «Коды ошибок API»):
 *   {"code": "...", "message": "текст для пользователя", "fields": {"поле": "сообщение"}}
 * fields есть только у 400.
 */
import type { NextFunction, Request, Response } from "express";
import type { FieldErrors } from "../domain/bugDraft";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  INTERNAL_ERROR: 500,
};

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public fields?: FieldErrors,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export const validationError = (fields: FieldErrors) => {
  const n = Object.keys(fields).length;
  return new ApiError("VALIDATION_ERROR", `Исправьте ошибки: ${n} ${plural(n, "поле", "поля", "полей")}`, fields);
};
export const notFound = (what = "Объект не найден") => new ApiError("NOT_FOUND", what);
export const forbidden = (message: string) => new ApiError("FORBIDDEN", message);

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Последний обработчик Express: превращает любую ошибку в ответ нужного формата. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    res.status(err.status).json({ code: err.code, message: err.message, fields: err.fields });
    return;
  }
  // Сломанный JSON в теле запроса
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ code: "VALIDATION_ERROR", message: "Некорректный JSON в теле запроса" });
    return;
  }
  console.error(err);
  res.status(500).json({ code: "INTERNAL_ERROR", message: "Что-то пошло не так, попробуйте ещё раз" });
}
