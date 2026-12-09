import { Router } from "express";
import { login, logout, register } from "../../services/authService.js";
import { sessionCookieName, sessionCookieOptions, sessionToken } from "../auth.js";

export const authRoutes = Router();

authRoutes.post("/register", async (req, res) => {
  const { token, expiresAt } = await register(req.body);
  res.cookie(sessionCookieName, token, { ...sessionCookieOptions, expires: expiresAt }).status(201).end();
});

authRoutes.post("/login", async (req, res) => {
  const { token, expiresAt } = await login(req.body);
  await logout(sessionToken(req));
  res.cookie(sessionCookieName, token, { ...sessionCookieOptions, expires: expiresAt }).status(204).end();
});

authRoutes.post("/logout", async (req, res) => {
  await logout(sessionToken(req));
  res.clearCookie(sessionCookieName, sessionCookieOptions).status(204).end();
});
