import { checkPassword } from "../domain/userCredentials.js";

export type UserProfile = { id: string; fullName: string; email: string };

export class User {
  declare id: string;
  declare fullName: string;
  declare email: string;
  declare createdAt: Date;
  declare passwordHash?: string | null;

  checkPassword(raw: string): Promise<boolean> {
    return checkPassword(raw, this.passwordHash ?? null);
  }

  unreadCount(countForRecipient: (id: string) => Promise<number>): Promise<number> {
    return countForRecipient(this.id);
  }

  toProfile(): UserProfile {
    const { id, fullName, email } = this;
    return { id, fullName, email };
  }
}
