import { Router } from "express";
import * as projectService from "../../services/projectService.js";
import { currentUser } from "../auth.js";
import { bodyFields, uuidPattern } from "../../domain/projectInput.js";
import * as management from "../../services/projectManagement.js";
import { ApiError } from "../errors.js";

export const projectRoutes = Router();

function id(raw: string): string {
  if (!uuidPattern.test(raw)) throw new ApiError("NOT_FOUND", "Запись не найдена");
  return raw;
}

projectRoutes.get("/", async (req, res) => {
  res.json(await projectService.listProjects(currentUser(req).id, req.query.includeArchived === "true"));
});

projectRoutes.get("/:id", async (req, res) => {
  res.json(await projectService.getProject(currentUser(req).id, id(req.params.id)));
});

projectRoutes.post("/", async (req, res) => {
  res.status(201).json(await management.createProject(currentUser(req).id, req.body));
});

projectRoutes.patch("/:id", async (req, res) => {
  await management.editProject(currentUser(req).id, id(req.params.id), req.body);
  res.sendStatus(204);
});

projectRoutes.post("/:id/restore", async (req, res) => {
  await management.restoreProject(currentUser(req).id, id(req.params.id));
  res.sendStatus(204);
});

projectRoutes.post("/:id/archive", async (req, res) => {
  await management.archiveProject(currentUser(req).id, id(req.params.id));
  res.sendStatus(204);
});

projectRoutes.post("/:id/members", async (req, res) => {
  await management.addMember(currentUser(req).id, id(req.params.id), req.body);
  res.sendStatus(204);
});

projectRoutes.patch("/:id/members/:userId", async (req, res) => {
  await management.changeMember(currentUser(req).id, id(req.params.id), id(req.params.userId), bodyFields(req.body));
  res.sendStatus(204);
});

projectRoutes.delete("/:id/members/:userId", async (req, res) => {
  await management.changeMember(currentUser(req).id, id(req.params.id), id(req.params.userId));
  res.sendStatus(204);
});

projectRoutes.post("/:id/releases", async (req, res) => {
  await management.addRelease(currentUser(req).id, id(req.params.id), req.body);
  res.sendStatus(204);
});

projectRoutes.patch("/:id/releases/:releaseId", async (req, res) => {
  await management.changeRelease(currentUser(req).id, id(req.params.id), id(req.params.releaseId), bodyFields(req.body));
  res.sendStatus(204);
});

projectRoutes.delete("/:id/releases/:releaseId", async (req, res) => {
  await management.changeRelease(currentUser(req).id, id(req.params.id), id(req.params.releaseId));
  res.sendStatus(204);
});
