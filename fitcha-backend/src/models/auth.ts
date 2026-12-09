import type { User } from "./user.js";

export class UserSession {
  declare tokenHash: Buffer;
  declare userId: string;
  declare createdAt: Date;
  declare expiresAt: Date;
  declare user: User;
}

export class LoginAttempt {
  declare emailKey: Buffer;
  declare windowStart: Date;
  declare failures: number;
  declare blockedUntil: Date | null;
}
