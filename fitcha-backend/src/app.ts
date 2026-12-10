import { resolve } from "node:path";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { database } from "./db/database.js";
import { PostgresFileStorage } from "./storage/postgresFileStorage.js";
import { requireUser, currentUser, requireTrustedOrigin } from "./http/auth.js";
import { errorHandler, ApiError } from "./http/errors.js";
import { bugRoutes } from "./http/routes/bugRoutes.js";
import { projectRoutes } from "./http/routes/projectRoutes.js";
import { authRoutes } from "./http/routes/authRoutes.js";
import { notificationRoutes } from "./http/routes/notificationRoutes.js";
import { getMe } from "./services/projectService.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(cors({ origin: config.corsOrigin, credentials: true }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} мс)`));
    next();
  });

  const api = express.Router();

  api.get("/health", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await new PostgresFileStorage(database.manager).checkReady();
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  api.use(requireTrustedOrigin);
  api.use(express.json({ limit: "1mb" }));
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
