/**
 * ВРЕМЕННЫЙ вход (неделя 1). Пользователь выбирается на экране входа,
 * и фронтенд передаёт его id в заголовке X-User-Id.
 *
 * На неделе 2 эту функцию заменит проверка JWT из заголовка
 * Authorization: Bearer <token> (UC-01, UC-02, АД-01, АД-02). Маршруты при этом
 * не изменятся: они по-прежнему будут брать пользователя из req.user.
 */
import type { NextFunction, Request, Response } from "express";
import { pool } from "../db/pool";
import { findUserById, type User } from "../repositories/userRepository";
import { ApiError } from "./errors";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  const id = req.header("X-User-Id");
  const user = id && UUID.test(id) ? await findUserById(pool, id) : null;
  if (!user) throw new ApiError("UNAUTHORIZED", "Войдите в систему");
  req.user = user;
  next();
}

/** Пользователь текущего запроса (после requireUser он всегда есть). */
export function currentUser(req: Request): User {
  if (!req.user) throw new ApiError("UNAUTHORIZED", "Войдите в систему");
  return req.user;
}
