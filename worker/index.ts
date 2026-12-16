import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { database } from "../lib/db";
import { runtimeDetails, type Runtime } from "../lib/runtimes";
import { docker, evaluate } from "./engine";
import { claim, runEvaluation, type EvaluationTarget } from "../lib/evaluator/jobs";

let stopping = false;
process.on("SIGTERM", () => { stopping = true; });
process.on("SIGINT", () => { stopping = true; });

async function imageId(reference: string) {
  const image = await docker(["image", "inspect", "--format", "{{.Id}}", "--", reference]);
  const id = image.stdout.trim();
  return image.code === 0 && /^sha256:[a-f0-9]{64}$/.test(id) ? id : null;
}

async function main() {
  const python = await imageId(process.env.SANDBOX_IMAGE || "proof-of-work-python:local");
  if (!python) throw new Error("Build the Python evaluator image before starting the worker");
  const node = await imageId(process.env.NODE_SANDBOX_IMAGE || "proof-of-work-node:local");
  const targets: Partial<Record<Runtime, EvaluationTarget>> = { python: { image: python, version: runtimeDetails.python.engine } };
  if (node) {
    targets.javascript = { image: node, version: runtimeDetails.javascript.engine };
    targets.react = { image: node, version: runtimeDetails.react.engine };
  } else {
    console.warn("Build the Node evaluator image to enable JavaScript and React");
  }
  console.log("Polling for evaluations", Object.keys(targets).join(", "));
  while (!stopping) {
    const lease = randomUUID();
    const job = await claim(lease, targets);
    if (!job) { await delay(1000); continue; }
    await runEvaluation(job, lease, work => evaluate(work.image_id, work.source, work.info.starter,
      work.fixtures, work.rubric, work.fixture_hash, docker, work.runtime), false);
  }
}
void main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (process.env.DATABASE_URL) return database().end();
});
