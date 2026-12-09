import { httpUrl, text, uuidPattern } from "../domain/projectInput.js";
import { validationError } from "../http/errors.js";
import { CommitLink, type LinkType } from "../models/commitLink.js";
import { findManagerIds, findReleaseById } from "../repositories/projectRepository.js";
import type { ExecuteBugCommand } from "./bugActionService.js";

function linkInfo(url: string): { url: string; type: LinkType; label: string } {
  const path = new URL(url).pathname;
  const merge = path.match(/\/(?:merge_requests|pull)\/(\d+)(?:\/|$)/);
  if (merge) return { url, type: "MERGE_REQUEST", label: `MR #${merge[1]}`.slice(0, 100) };
  const commit = path.match(/\/commits?\/([a-f0-9]+)/i);
  return { url, type: "COMMIT", label: commit ? `Коммит ${commit[1].slice(0, 12)}` : new URL(url).hostname.slice(0, 100) };
}

function reviewNote(value: unknown, required = false): string {
  const note = text(value);
  if ((required && !note) || note.length > 2000) {
    throw validationError({ note: required ? "Укажите причину возврата (1–2000 символов)" : "Комментарий должен содержать не более 2000 символов" });
  }
  return note;
}

export const submit: ExecuteBugCommand = async (db, bug, fields, actorId) => {
  const urls = Array.isArray(fields.links) ? fields.links.map(text) : [];
  if (!urls.length || urls.length > 10 || urls.some((url) => url.length > 2000 || !httpUrl(url))) {
    throw validationError({ links: "Укажите от 1 до 10 ссылок http:// или https://" });
  }
  const id = text(fields.releaseId);
  const release = uuidPattern.test(id) ? await findReleaseById(db, id, bug.projectId) : null;
  if (!release) throw validationError({ releaseId: "Выберите релиз этого ПО" });
  const note = reviewNote(fields.note);
  const links = [...new Set(urls)].map((url) => db.create(CommitLink, { ...linkInfo(url), bugId: bug.id, addedById: actorId }));
  bug.submit(links, release);
  await db.createQueryBuilder().insert().into(CommitLink).values(links).orIgnore().execute();
  return {
    event: "SUBMITTED", details: note,
    notifications: [{ type: "BUG_SUBMITTED", recipients: [bug.authorId], text: `${bug.getKey()}: исправление передано на проверку` }],
  };
};

export const close: ExecuteBugCommand = async (db, bug, fields) => {
  const note = reviewNote(fields.note);
  bug.close();
  return {
    event: "CLOSED", details: note,
    notifications: [{ type: "BUG_CLOSED", recipients: [bug.assigneeId, ...await findManagerIds(db, bug.projectId)], text: `${bug.getKey()}: баг закрыт` }],
  };
};

export const returnForRework: ExecuteBugCommand = (_db, bug, fields) => {
  const reason = reviewNote(fields.note, true);
  const details = bug.returnForRework(reason);
  return {
    event: "RETURNED", details,
    notifications: [{ type: "BUG_RETURNED", recipients: [bug.assigneeId], text: `${bug.getKey()}: возвращён на доработку` }],
  };
};
