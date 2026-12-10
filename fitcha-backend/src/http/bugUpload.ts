import { raw, type Request } from "express";
import { validationError } from "./errors.js";
import { readUpload } from "../services/attachments.js";
import type { Upload } from "../storage/postgresFileStorage.js";

export const uploadBody = raw({ type: "multipart/form-data", limit: "32mb" });

export async function bugInput(req: Request): Promise<{ fields: Record<string, unknown>; files: Upload[] }> {
  if (!req.is("multipart/form-data")) return { fields: req.body ?? {}, files: [] };
  let form;
  let fields;
  try {
    form = await new Response(req.body, { headers: { "content-type": req.header("content-type")! } }).formData();
    fields = JSON.parse(String(form.get("fields") ?? "{}"));
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new Error();
  } catch {
    throw validationError({ attachments: "Не удалось прочитать данные формы" });
  }
  const files: Upload[] = [];
  for (const file of form.getAll("files")) {
    if (typeof file === "string") throw validationError({ attachments: "Ожидается файл" });
    files.push(await readUpload(file));
  }
  return { fields, files };
}
