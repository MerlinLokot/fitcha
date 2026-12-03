import type { Bug } from "./bug";
import { BugActivity } from "./bugActivity";

export class Comment extends BugActivity {
  declare id: number;
  declare bugId: number;
  declare bug: Bug;
  declare text: string;
  declare editedAt: Date | null;

  summary(): string {
    return this.text;
  }

  toView() {
    return { id: this.id, text: this.summary(), authorName: this.author.fullName, createdAt: this.createdAt };
  }
}
