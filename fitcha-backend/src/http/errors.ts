import type { NextFunction, Request, Response } from "express";
import { QueryFailedError } from "typeorm";
import type { FieldErrors } from "../domain/bugDraft.js";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "LOGIN_BLOCKED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_TRANSITION"
  | "INTERNAL_ERROR"
  | "CONFLICT";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  LOGIN_BLOCKED: 429,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  INTERNAL_ERROR: 500,
  CONFLICT: 409,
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

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    res.status(err.status).json({ code: err.code, message: err.message, fields: err.fields });
    return;
  }
  if (err instanceof Error && "type" in err && err.type === "entity.too.large") {
    res.status(413).json({ code: "VALIDATION_ERROR", message: "Превышен допустимый размер запроса" });
    return;
  }
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ code: "VALIDATION_ERROR", message: "Некорректный JSON в теле запроса" });
    return;
  }
  if (err instanceof QueryFailedError) {
    // TypeORM's error includes SQL parameters, including password and session hashes.
    const { code, constraint } = err.driverError as { code?: string; constraint?: string };
    console.error("Ошибка запроса PostgreSQL", { code, constraint });
  } else {
    console.error(err);
  }
  res.status(500).json({ code: "INTERNAL_ERROR", message: "Что-то пошло не так, попробуйте ещё раз" });
}
