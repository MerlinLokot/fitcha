import type { Bug } from "./bug.js";
import type { User } from "./user.js";

export const LINK_TYPES = ["COMMIT", "MERGE_REQUEST"] as const;
export type LinkType = (typeof LINK_TYPES)[number];

export class CommitLink {
  declare id: number;
  declare bugId: number;
  declare bug: Bug;
  declare url: string;
  declare type: LinkType;
  declare label: string;
  declare addedById: string;
  declare addedBy: User;
  declare addedAt: Date;
}
