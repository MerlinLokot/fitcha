import type { EntityManager } from "typeorm";
import { Attachment } from "../models/attachment.js";

export type Upload = { name: string; mime: string; bytes: Buffer };

type AttachmentRow = {
  id: number;
  bug_id: number;
  name: string;
  mime_type: string;
  size: number;
  author_id: string;
  created_at: Date;
};
type StoredFile = { name: string; content: Buffer };

export interface FileStorage {
  save(bugId: number, authorId: string, file: Upload): Promise<number>;
  list(bugId: number): Promise<Attachment[]>;
  load(bugId: number, fileId: number): Promise<StoredFile | null>;
}

export class PostgresFileStorage implements FileStorage {
  constructor(private readonly db: EntityManager) {}

  async save(bugId: number, authorId: string, { name, mime, bytes }: Upload): Promise<number> {
    const [file] = await this.db.query<{ id: number }[]>(`
      INSERT INTO bug_attachments (bug_id, author_id, name, mime_type, content)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `, [bugId, authorId, name, mime, bytes]);
    return file.id;
  }

  async list(bugId: number): Promise<Attachment[]> {
    const rows = await this.db.query<AttachmentRow[]>(`
      SELECT id, bug_id, name, mime_type, octet_length(content) AS size, author_id, created_at
      FROM bug_attachments WHERE bug_id = $1 ORDER BY id
    `, [bugId]);
    return rows.map(({ id, bug_id, name, mime_type, size, author_id, created_at }) =>
      new Attachment(id, bug_id, name, mime_type, size, author_id, created_at));
  }

  async load(bugId: number, fileId: number): Promise<StoredFile | null> {
    const [file] = await this.db.query<StoredFile[]>(`
      SELECT name, content FROM bug_attachments WHERE bug_id = $1 AND id = $2
    `, [bugId, fileId]);
    return file ?? null;
  }

  async checkReady(): Promise<void> {
    await this.db.query("SELECT 1 FROM bug_attachments LIMIT 0");
  }
}
