import type { NotificationType } from "../domain/enums.js";
import type { Bug } from "./bug.js";
import type { Project } from "./project.js";
import type { User } from "./user.js";

export class Notification {
  declare id: number;
  declare recipientId: string;
  declare type: NotificationType;
  declare text: string;
  declare read: boolean;
  declare bugId: number | null;
  declare projectId: string | null;
  declare createdAt: Date;
  declare recipient: User;
  declare bug: Bug | null;
  declare project: Project | null;

  markRead(): void {
    this.read = true;
  }

  toView() {
    const { id, text, read, bugId, projectId, createdAt } = this;
    return { id, text, read, bugId, projectId, createdAt };
  }
}
