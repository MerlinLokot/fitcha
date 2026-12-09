import type { Project } from "./project.js";

export const RELEASE_STATUSES = ["PLANNED", "RELEASED"] as const;
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

export class Release {
  declare id: string;
  declare projectId: string;
  declare version: string;
  declare plannedDate: string | null;
  declare status: ReleaseStatus;
  declare project: Project;

  markReleased(): void {
    this.status = "RELEASED";
  }

  toView() {
    const { id, version, plannedDate, status } = this;
    return { id, version, plannedDate, status };
  }
}
