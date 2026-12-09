import { Router } from "express";
import * as notifications from "../../services/notificationService.js";
import { currentUser } from "../auth.js";
import { notFound } from "../errors.js";

export const notificationRoutes = Router();

notificationRoutes.get("/", async (req, res) => {
  res.set("Cache-Control", "no-store").json(await notifications.listNotifications(currentUser(req).id));
});

notificationRoutes.post("/read-all", async (req, res) => {
  await notifications.readAllNotifications(currentUser(req).id);
  res.sendStatus(204);
});

notificationRoutes.post("/:id/read", async (req, res) => {
  const id = Number(req.params.id);
  if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id < 1) throw notFound("Уведомление не найдено");
  await notifications.readNotification(currentUser(req).id, id);
  res.sendStatus(204);
});
