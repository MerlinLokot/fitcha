import type { StageBugAction } from "../domain/accessPolicy";
import type { PrepareBugAction } from "./bugActionService";
import { preparePlan, prepareReplan } from "./bugPlanning";

export const stageCommands = {
  PLAN: preparePlan,
  REPLAN: prepareReplan,
} satisfies Partial<Record<StageBugAction, PrepareBugAction>>;

export function isStageCommand(action: unknown): action is keyof typeof stageCommands {
  return typeof action === "string" && Object.hasOwn(stageCommands, action);
}
