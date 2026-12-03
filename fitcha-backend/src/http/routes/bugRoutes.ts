import { Router } from "express";
import { BUG_STATUSES, PRIORITIES, type BugStatus, type Priority } from "../../domain/enums";
import { parseBugId } from "../../domain/bugActionInput";
import * as bugService from "../../services/bugService";
import { executeBugAction } from "../../services/bugActionService";
import { isStageCommand } from "../../services/bugCommands";
import { currentUser } from "../auth";
import { ApiError, validationError } from "../errors";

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

bugRoutes.post("/", async (req, res) => {
  const bug = await bugService.createBug(currentUser(req).id, req.body);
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

bugRoutes.post("/:id/actions", async (req, res) => {
  const fields = req.body && typeof req.body === "object" ? req.body as Record<string, unknown> : {};
  const action = fields.action;
  if (!isStageCommand(action)) throw validationError({ action: "Действие недоступно" });
  res.json(await executeBugAction(currentUser(req).id, bugId(req.params.id), action, fields));
});
