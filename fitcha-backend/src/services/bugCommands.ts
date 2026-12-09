import type { StageBugAction } from "../domain/accessPolicy";
import type { ExecuteBugCommand } from "./bugActionService";
import { preparePlan, prepareReplan } from "./bugPlanning";
import { submit, close, returnForRework } from "./bugReview";
import { prepareReject } from "./bugRejection";

const take: ExecuteBugCommand = (_db, bug) => {
  bug.take();
  return { event: "TAKEN", details: "Баг взят в работу назначенным разработчиком" };
};

export const stageCommands = {
  PLAN: preparePlan,
  REPLAN: prepareReplan,
  REJECT: prepareReject,
  TAKE: take,
  SUBMIT: submit,
  CLOSE: close,
  RETURN: returnForRework,
} satisfies Partial<Record<StageBugAction, ExecuteBugCommand>>;

export function isStageCommand(action: unknown): action is keyof typeof stageCommands {
  return typeof action === "string" && Object.hasOwn(stageCommands, action);
}
