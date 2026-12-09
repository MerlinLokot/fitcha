import { resolve } from "node:path";
import cors from "cors";
import express from "express";
import { config } from "./config";
import { database } from "./db/database";
import { requireUser, currentUser, requireTrustedOrigin } from "./http/auth";
import { errorHandler, ApiError } from "./http/errors";
import { bugRoutes } from "./http/routes/bugRoutes";
import { projectRoutes } from "./http/routes/projectRoutes";
import { authRoutes } from "./http/routes/authRoutes";
import { notificationRoutes } from "./http/routes/notificationRoutes";
import { getMe } from "./services/projectService";

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} мс)`));
    next();
  });

  const api = express.Router();

  api.get("/health", async (_req, res) => {
    await database.query("SELECT 1");
    res.json({ status: "ok" });
  });
  api.use(requireTrustedOrigin);
  api.use("/auth", authRoutes);

  api.use(requireUser);
  api.get("/me", async (req, res) => {
    res.set("Cache-Control", "no-store").json(await getMe(currentUser(req).id));
  });
  api.use("/projects", projectRoutes);
  api.use("/bugs", bugRoutes);
  api.use("/notifications", notificationRoutes);

  api.use(() => {
    throw new ApiError("NOT_FOUND", "Страница не найдена");
  });

  app.use("/api", api);
  if (process.env.FRONTEND_DIST) {
    const directory = resolve(process.env.FRONTEND_DIST);
    app.use(express.static(directory));
    app.get("/{*path}", (req, res, next) => {
      if (req.accepts("html")) res.sendFile(resolve(directory, "index.html"));
      else next();
    });
  }
  app.use(errorHandler);
  return app;
}
