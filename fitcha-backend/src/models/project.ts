import type { ProjectStatus } from "../domain/enums.js";
import type { ProjectMember } from "./projectMember.js";
import type { Release } from "./release.js";

export class Project {
  declare id: string;
  declare name: string;
  declare description: string | null;
  declare repositoryUrl: string | null;
  declare status: ProjectStatus;
  declare createdAt: Date;
  declare members: ProjectMember[];
  declare releases: Release[];

  declare projectManagerId: string | null;
  declare projectManager: ProjectMember | null;

  archive(): void {
    this.status = "ARCHIVED";
  }

  isActive(): boolean {
    return this.status === "ACTIVE";
  }
}
