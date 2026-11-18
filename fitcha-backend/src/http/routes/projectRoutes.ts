import { Router } from "express";
import * as projectService from "../../services/projectService";
import { currentUser } from "../auth";
import { ApiError } from "../errors";

export const projectRoutes = Router();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/projects?includeArchived=true — СЦ-07
projectRoutes.get("/", async (req, res) => {
  res.json(await projectService.listProjects(currentUser(req).id, req.query.includeArchived === "true"));
});

// GET /api/projects/{id} — ПО, участники, релизы
projectRoutes.get("/:id", async (req, res) => {
  if (!UUID.test(req.params.id)) throw new ApiError("NOT_FOUND", "ПО не найдено");
  res.json(await projectService.getProject(currentUser(req).id, req.params.id));
});
