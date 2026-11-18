import type { NextFunction, Request, Response } from "express";
import { pool } from "../db/pool";
import { findUserById, type User } from "../repositories/userRepository";
import { ApiError } from "./errors";

declare global {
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

export function currentUser(req: Request): User {
  if (!req.user) throw new ApiError("UNAUTHORIZED", "Войдите в систему");
  return req.user;
}
