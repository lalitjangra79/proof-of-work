import { Sandbox } from "@vercel/sandbox";
import { randomUUID } from "node:crypto";
import { database } from "../db";
import { runtimeDetails, type Runtime } from "../runtimes";
import { evaluate, type docker } from "./engine";
import { claim, runEvaluation, type EvaluationTarget } from "./jobs";

// The VM starts its processes in a delegated cgroup. Move them to a leaf so
// Docker can give each untrusted container its own CPU, memory, and PID limits.
const startDocker = `
set -eu
root=/sys/fs/cgroup
mkdir -p "$root/proof-host"
for attempt in 1 2 3 4 5 6; do
  while read -r pid; do
    printf '%s\\n' "$pid" > "$root/proof-host/cgroup.procs" 2>/dev/null || true
  done < "$root/cgroup.procs"
  if printf '%s\\n' '+cpu +memory +pids' > "$root/cgroup.subtree_control"; then
    exec dockerd --bridge=none --iptables=false --ip6tables=false
  fi
  sleep 1
done
exit 1
`;

// This launcher runs in the disposable VM. Only Docker receives candidate data, via stdin.
const launcher = `
const { readFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { args, input, timeout } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const run = spawnSync("docker", args, { input, timeout, maxBuffer: 2 * 1024 * 1024, encoding: "utf8" });
const code = run.error?.code === "ENOBUFS" ? "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" : run.error?.code ?? run.status ?? 125;
process.stdout.write(JSON.stringify({ code, stdout: run.stdout || "", killed: run.error?.code === "ETIMEDOUT" }));
`;

export async function withDockerSandbox<T>(
  snapshotId: string,
  image: string,
  run: (runDocker: typeof docker) => Promise<T>,
) {
  const sandbox = await Sandbox.create({
    source: { type: "snapshot", snapshotId },
    networkPolicy: "deny-all",
    persistent: false,
    resources: { vcpus: 1 },
    timeout: 240_000,
  });
  try {
    await sandbox.runCommand({ sudo: true, cmd: "sh", args: ["-c", startDocker], detached: true });
    const ready = await sandbox.runCommand({
      sudo: true, cmd: "sh",
      args: ["-c", 'for i in $(seq 1 30); do docker info >/dev/null 2>&1 && exec docker image inspect --format "{{.Id}}" -- "$1"; sleep 1; done; exit 1', "sh", image],
    });
    if (ready.exitCode !== 0 || (await ready.stdout()).trim() !== image) throw new Error("Docker image is unavailable");
    await sandbox.writeFiles([{ path: "/tmp/proof-docker.cjs", content: Buffer.from(launcher) }]);
    return await run(async (args, payload, timeout = 12000) => {
      const path = "/tmp/proof-docker-input.json";
      const input = payload === undefined ? undefined : JSON.stringify(payload);
      await sandbox.writeFiles([{ path, content: Buffer.from(JSON.stringify({ args, input, timeout })) }]);
      const result = await sandbox.runCommand({ sudo: true, cmd: "/usr/local/bin/node", args: ["/tmp/proof-docker.cjs", path] });
      if (result.exitCode !== 0) throw new Error("Docker launcher failed");
      return JSON.parse(await result.stdout()) as Awaited<ReturnType<typeof docker>>;
    });
  } finally {
    await sandbox.stop().catch(() => console.warn("Evaluation sandbox cleanup deferred to its timeout"));
  }
}

export async function evaluateSubmission(id: string) {
  const targets: Partial<Record<Runtime, EvaluationTarget & { snapshot: string }>> = {};
  const add = (runtime: Runtime, snapshot?: string, image?: string) => {
    if (snapshot && image && /^sha256:[a-f0-9]{64}$/.test(image)) {
      targets[runtime] = { image, snapshot, version: runtimeDetails[runtime].engine };
    }
  };
  add("python", process.env.EVALUATOR_SNAPSHOT_ID, process.env.EVALUATOR_IMAGE_ID);
  add("javascript", process.env.EVALUATOR_NODE_SNAPSHOT_ID, process.env.EVALUATOR_NODE_IMAGE_ID);
  add("react", process.env.EVALUATOR_NODE_SNAPSHOT_ID, process.env.EVALUATOR_NODE_IMAGE_ID);
  const lease = randomUUID();
  const job = await claim(lease, targets, id);
  if (!job) {
    const { rows } = await database().query<{ status: string }>("SELECT status FROM submissions WHERE id = $1", [id]);
    if (!rows.length || ["queued", "running"].includes(rows[0].status)) throw new Error("Submission is not ready");
    return;
  }
  const complete = await runEvaluation(job, lease, work => {
    const target = targets[work.runtime];
    if (!target) throw new Error("Runtime evaluator is unavailable");
    return withDockerSandbox(target.snapshot, work.image_id, docker =>
      evaluate(work.image_id, work.source, work.info.starter, work.fixtures, work.rubric, work.fixture_hash, docker, work.runtime),
    );
  }, true);
  if (!complete) throw new Error("Evaluation will be retried");
}
