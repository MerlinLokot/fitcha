/**
 * Контроллер багов: принимает HTTP-запрос, разбирает параметры и вызывает сервис.
 * Пути и ответы — из таблицы REST API (вкладка «Архитектура и API»).
 */
import { Router } from "express";
import { BUG_STATUSES, PRIORITIES, type BugStatus, type Priority } from "../../domain/enums";
import * as bugService from "../../services/bugService";
import { currentUser } from "../auth";
import { ApiError } from "../errors";

export const bugRoutes = Router();

/** ?status=NEW,PLANNED или ?status=NEW&status=PLANNED → только допустимые значения */
function listParam<T extends string>(value: unknown, allowed: readonly T[]): T[] | undefined {
  if (value === undefined) return undefined;
  const raw = (Array.isArray(value) ? value : [value]).flatMap((v) => String(v).split(","));
  const list = raw.map((v) => v.trim()).filter((v): v is T => allowed.includes(v as T));
  return list.length ? list : undefined;
}

function bugId(raw: string): number {
  const id = Number(String(raw).replace(/^BUG-/i, ""));
  if (!Number.isInteger(id) || id <= 0) throw new ApiError("NOT_FOUND", "Баг не найден");
  return id;
}

const SORTS = ["deadline", "priority", "created", "number"] as const;

// GET /api/bugs — СЦ-03, экран Э-03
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

// POST /api/bugs — СЦ-08 / UC-07, АД-07, СД-1. Файлы (multipart) — на неделе 3.
bugRoutes.post("/", async (req, res) => {
  const bug = await bugService.createBug(currentUser(req).id, req.body);
  res.status(201).json(bug);
});

// GET /api/bugs/{id} — карточка бага (Э-06…Э-11) с allowedActions
bugRoutes.get("/:id", async (req, res) => {
  res.json(await bugService.getBug(currentUser(req).id, bugId(req.params.id)));
});

// GET /api/bugs/{id}/history — история (BugEvent)
bugRoutes.get("/:id/history", async (req, res) => {
  res.json(await bugService.getHistory(currentUser(req).id, bugId(req.params.id)));
});
