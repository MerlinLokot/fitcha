import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import type { UserProfile } from "../models/user.js";
import { sessionUser } from "../services/authService.js";
import { ApiError, forbidden } from "./errors.js";

declare global {
  namespace Express {
    interface Request {
      user?: UserProfile;
    }
  }
}

export const sessionCookieName = "fitcha_session";
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.production || config.corsOrigin.startsWith("https:"),
  path: "/api",
};

export function sessionToken(req: Request) {
  const entry = req.header("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(sessionCookieName + "="));
  return entry?.slice(sessionCookieName.length + 1);
}

export function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction) {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.header("origin");
    const originRequired = config.production || !!origin;
    if ((originRequired && origin !== config.corsOrigin) || req.header("sec-fetch-site") === "cross-site") {
      throw forbidden("Запрос отправлен с недоверенного сайта");
    }
  }
  next();
}

export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  const user = await sessionUser(sessionToken(req));
  if (!user) throw new ApiError("UNAUTHORIZED", "Войдите в систему");
  req.user = user;
  next();
}

export function currentUser(req: Request): UserProfile {
  if (!req.user) throw new ApiError("UNAUTHORIZED", "Войдите в систему");
  return req.user;
}
