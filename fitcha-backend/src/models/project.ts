import type { ProjectStatus } from "../domain/enums";
import type { ProjectMember } from "./projectMember";
import type { Release } from "./release";

export class Project {
  declare id: string;
  declare name: string;
  declare description: string | null;
  declare repositoryUrl: string | null;
  declare status: ProjectStatus;
  declare createdAt: Date;
  declare members: ProjectMember[];
  declare releases: Release[];

  archive(): void {
    this.status = "ARCHIVED";
  }

  isActive(): boolean {
    return this.status === "ACTIVE";
  }
}
