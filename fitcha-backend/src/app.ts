import cors from "cors";
import express from "express";
import { config } from "./config";
import { pool } from "./db/pool";
import { requireUser, currentUser } from "./http/auth";
import { errorHandler, ApiError } from "./http/errors";
import { bugRoutes } from "./http/routes/bugRoutes";
import { projectRoutes } from "./http/routes/projectRoutes";
import { listUsersWithMemberships } from "./repositories/userRepository";
import { getMe } from "./services/projectService";

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: "1mb" }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} мс)`));
    next();
  });

  const api = express.Router();

  api.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  });
  api.get("/dev/users", async (_req, res) => {
    res.json(await listUsersWithMemberships(pool));
  });

  api.use(requireUser);
  api.get("/me", async (req, res) => {
    res.json(await getMe(currentUser(req).id));
  });
  api.use("/projects", projectRoutes);
  api.use("/bugs", bugRoutes);

  api.use(() => {
    throw new ApiError("NOT_FOUND", "Страница не найдена");
  });

  app.use("/api", api);
  app.use(errorHandler);
  return app;
}
