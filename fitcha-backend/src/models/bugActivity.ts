import type { User } from "./user.js";

export abstract class BugActivity {
  declare authorId: string;
  declare author: User;
  declare createdAt: Date;

  abstract summary(): string;
}
