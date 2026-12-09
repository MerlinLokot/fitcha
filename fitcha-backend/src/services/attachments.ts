import type { EntityManager } from "typeorm";
import { validationError } from "../http/errors.js";
import { insertEvent } from "../repositories/bugRepository.js";

export type Upload = { name: string; mime: string; bytes: Buffer };

export async function readUpload(file: File): Promise<Upload> {
  const name = file.name;
  if (!name || name.length > 255 || /[\\/\x00-\x1f]/.test(name)) {
    throw validationError({ attachments: "Недопустимое имя файла" });
  }
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw validationError({ attachments: "Допустимый размер файла — от 1 байта до 10 МБ" });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  let mime: string;
  if (/\.png$/i.test(name) && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) {
    mime = "image/png";
  } else if (/\.jpe?g$/i.test(name) && bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) {
    mime = "image/jpeg";
  } else if (/\.(log|txt)$/i.test(name) && !bytes.includes(0)) {
    try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { throw validationError({ attachments: "Текстовый файл должен быть в UTF-8" }); }
    mime = "text/plain";
  } else {
    throw validationError({ attachments: "Выберите скриншот PNG/JPEG или текстовый лог TXT/LOG" });
  }
  return { name, mime, bytes };
}

export async function saveAttachments(db: EntityManager, bugId: number, authorId: string, files: Upload[]) {
  for (const { name, mime, bytes } of files) {
    await db.query("INSERT INTO bug_attachments (bug_id, author_id, name, mime_type, content) VALUES ($1,$2,$3,$4,$5)",
      [bugId, authorId, name, mime, bytes]);
    await insertEvent(db, { bugId, authorId, type: "ATTACHMENT_ADDED", details: name });
  }
}
