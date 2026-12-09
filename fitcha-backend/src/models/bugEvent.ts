import { BugActivity } from "./bugActivity.js";
import type { Bug } from "./bug.js";
import type { BugStatus, EventType } from "../domain/enums.js";

const eventLabels: Record<EventType, string> = {
  CREATED: "создал(а) баг",
  PLANNED: "запланировал(а) исправление",
  REPLANNED: "перепланировал(а)",
  REJECTED: "отклонил(а) баг",
  TAKEN: "взял(а) в работу",
  SUBMITTED: "передал(а) на проверку",
  RETURNED: "вернул(а) на доработку",
  CLOSED: "закрыл(а) баг",
  COMMENTED: "прокомментировал(а)",
  ATTACHMENT_ADDED: "добавил(а) файл",
};

export class BugEvent extends BugActivity {
  declare id: number;
  declare bugId: number;
  declare bug: Bug;
  declare type: EventType;
  declare fromStatus: BugStatus | null;
  declare toStatus: BugStatus | null;
  declare details: string | null;

  summary(): string {
    return eventLabels[this.type];
  }

  toView() {
    const { id, type, fromStatus, toStatus, details, createdAt, author } = this;
    return { id, type, fromStatus, toStatus, details, createdAt, authorId: author.id,
      authorName: author.fullName, summary: this.summary() };
  }
}
