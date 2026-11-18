/**
 * Сборка приложения Express. Порядок важен:
 *   разбор JSON → журнал → открытые маршруты → проверка пользователя → защищённые маршруты → ошибки.
 */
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

  // Журнал запросов: метод, путь, статус, время
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} мс)`));
    next();
  });

  const api = express.Router();

  // Открытые маршруты
  api.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  });
  // ВРЕМЕННО (неделя 1): список пользователей для экрана выбора пользователя.
  // На неделе 2 вместо него появятся POST /auth/register и POST /auth/login.
  api.get("/dev/users", async (_req, res) => {
    res.json(await listUsersWithMemberships(pool));
  });

  // Всё ниже — только для вошедшего пользователя
  api.use(requireUser);
  api.get("/me", async (req, res) => {
    res.json(await getMe(currentUser(req).id));
  });
  api.use("/projects", projectRoutes);
  api.use("/bugs", bugRoutes);

  // Неизвестный адрес внутри /api
  api.use(() => {
    throw new ApiError("NOT_FOUND", "Такого адреса API нет");
  });

  app.use("/api", api);
  app.use(errorHandler);
  return app;
}
