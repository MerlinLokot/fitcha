import { Router } from "express";
import { BUG_STATUSES, PRIORITIES, type BugStatus, type Priority } from "../../domain/enums.js";
import { parseBugId } from "../../domain/bugActionInput.js";
import * as bugService from "../../services/bugService.js";
import { executeBugAction } from "../../services/bugActionService.js";
import { isStageCommand } from "../../services/bugCommands.js";
import { bugInput, uploadBody } from "../bugUpload.js";
import { currentUser } from "../auth.js";
import { ApiError, validationError } from "../errors.js";

export const bugRoutes = Router();

function listParam<T extends string>(value: unknown, allowed: readonly T[]): T[] | undefined {
  if (value === undefined) return undefined;
  const raw = (Array.isArray(value) ? value : [value]).flatMap((v) => String(v).split(","));
  const list = raw.map((v) => v.trim()).filter((v): v is T => allowed.includes(v as T));
  return list.length ? list : undefined;
}

function bugId(raw: string): number {
  const id = parseBugId(raw);
  if (id === null) throw new ApiError("NOT_FOUND", "Баг не найден");
  return id;
}

const SORTS = ["deadline", "priority", "created", "number"] as const;

bugRoutes.get("/", async (req, res) => {
  const q = req.query;
  const sort = SORTS.includes(q.sort as (typeof SORTS)[number])
    ? (q.sort as (typeof SORTS)[number])
    : "deadline";
  const size = Math.min(Math.max(Number(q.size) || 25, 1), 100);
  const page = Math.max(Number(q.page) || 0, 0);

  res.json(
    await bugService.listBugs({
      userId: currentUser(req).id,
      projectId: typeof q.projectId === "string" && q.projectId ? q.projectId : undefined,
      statuses: listParam<BugStatus>(q.status, BUG_STATUSES),
      priorities: listParam<Priority>(q.priority, PRIORITIES),
      assignee: typeof q.assignee === "string" && q.assignee ? q.assignee : undefined,
      authorMe: q.author === "me",
      awaitingReview: q.awaitingReview === "true",
      overdue: q.overdue === "true",
      q: typeof q.q === "string" && q.q.trim() ? q.q : undefined,
      sort,
      order: q.order === "desc" ? "desc" : "asc",
      page,
      size,
    }),
  );
});

bugRoutes.post("/", uploadBody, async (req, res) => {
  const { fields, files } = await bugInput(req);
  const bug = await bugService.createBug(currentUser(req).id, fields, files);
  res.status(201).json(bug);
});

bugRoutes.get("/:id", async (req, res) => {
  res.json(await bugService.getBug(currentUser(req).id, bugId(req.params.id)));
});

bugRoutes.get("/:id/history", async (req, res) => {
  res.json(await bugService.getHistory(currentUser(req).id, bugId(req.params.id)));
});

bugRoutes.get("/:id/comments", async (req, res) => {
  res.json(await bugService.getComments(currentUser(req).id, bugId(req.params.id)));
});

bugRoutes.post("/:id/comments", async (req, res) => {
  res.status(201).json(await bugService.addComment(currentUser(req).id, bugId(req.params.id), req.body));
});

bugRoutes.get("/:id/planning-options", async (req, res) => {
  res.json(await bugService.getPlanningOptions(currentUser(req).id, bugId(req.params.id)));
});

bugRoutes.post("/:id/attachments", uploadBody, async (req, res) => {
  const { files } = await bugInput(req);
  res.status(201).json(await bugService.attachFiles(currentUser(req).id, bugId(req.params.id), files));
});

bugRoutes.get("/:id/attachments/:fileId", async (req, res) => {
  const file = await bugService.downloadFile(currentUser(req).id, bugId(req.params.id), bugId(req.params.fileId));
  res.attachment(file.name).type("application/octet-stream").set("Cache-Control", "private, no-store")
    .set("X-Content-Type-Options", "nosniff").send(file.content);
});

bugRoutes.post("/:id/actions", uploadBody, async (req, res) => {
  const { fields, files } = await bugInput(req);
  const action = fields.action;
  if (!isStageCommand(action)) throw validationError({ action: "Действие недоступно" });
  res.json(await executeBugAction(currentUser(req).id, bugId(req.params.id), action, fields, files));
});
