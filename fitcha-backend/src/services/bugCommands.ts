import type { StageBugAction } from "../domain/accessPolicy";
import { nextStatus } from "../domain/bugWorkflow";
import type { PrepareBugAction } from "./bugActionService";
import { preparePlan, prepareReplan } from "./bugPlanning";
import { prepareReject } from "./bugRejection";

const prepareTake: PrepareBugAction = (_db, bug) => ({
  change: { status: nextStatus("TAKE", bug) },
  event: "TAKEN",
  details: "Баг взят в работу назначенным разработчиком",
});

export const stageCommands = {
  PLAN: preparePlan,
  REPLAN: prepareReplan,
  REJECT: prepareReject,
  TAKE: prepareTake,
} satisfies Partial<Record<StageBugAction, PrepareBugAction>>;

export function isStageCommand(action: unknown): action is keyof typeof stageCommands {
  return typeof action === "string" && Object.hasOwn(stageCommands, action);
}
