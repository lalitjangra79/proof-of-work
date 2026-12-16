import { send } from "@vercel/queue";
import type { Runtime } from "../runtimes";

export const evaluationTopic = "python-evaluations";

export async function notifyEvaluator(id: string, runtime: Runtime) {
  if (process.env.VERCEL === "1" || process.env.EVALUATOR_SNAPSHOT_ID) {
    const configured = runtime === "python"
      ? process.env.EVALUATOR_SNAPSHOT_ID && process.env.EVALUATOR_IMAGE_ID
      : process.env.EVALUATOR_NODE_SNAPSHOT_ID && process.env.EVALUATOR_NODE_IMAGE_ID;
    if (!configured) {
      throw new Error("Hosted evaluator is unavailable");
    }
    await send(evaluationTopic, { id }, { idempotencyKey: id });
  }
}
