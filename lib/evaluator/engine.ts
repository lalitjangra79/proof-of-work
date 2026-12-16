import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { CaseResult, Evidence, Fixture, Rubric } from "../evaluation";
import { runtimeDetails, type Runtime } from "../runtimes";

export type { CaseResult, Evidence, Rubric } from "../evaluation";

export const engineVersion = runtimeDetails.python.engine;

const descriptions = {
  LINE_LENGTH: "Break this line into smaller expressions to make the logic easier to read.",
  TAB_INDENT: "Use spaces consistently for indentation.",
  SYNTAX: "Fix the Python syntax around this line before rerunning the task.",
  ENTRY_POINT: "Provide a module-level solve function with the input described in the brief.",
  ANALYSIS_LIMIT: "The static analyzer reached its resource limit. Simplify the module before submitting again.",
  COMPLEXITY: "Extract related decisions into smaller functions to make the branches easier to test.",
  BARE_EXCEPT: "Catch the specific exceptions this block can recover from.",
  RISKY_IMPORT: "Review this import and use a narrowly scoped standard-library alternative where possible.",
  RISKY_CALL: "Replace this runtime evaluation or execution call with explicit parsing or operations.",
  SHELL_TRUE: "Avoid passing data through a shell. Prefer a structured argument list where a subprocess is required.",
} as const;

const codes = Object.keys(descriptions) as [keyof typeof descriptions, ...(keyof typeof descriptions)[]];
const analyzerOutput = z.object({
  findings: z.array(z.object({ code: z.enum(codes), line: z.number().int().positive() })),
  fingerprint: z.array(z.string().regex(/^[a-f0-9]{24}$/)),
});
export type Finding = z.infer<typeof analyzerOutput>["findings"][number];

export function grade(tests: CaseResult[], findings: Finding[], rubric: Rubric) {
  const correctness = tests.filter(test => test.kind !== "performance");
  const performance = tests.filter(test => test.kind === "performance");
  const count = (group: CaseResult[]) => group.filter(test => test.outcome === "pass").length;
  const securityCount = findings.filter(finding => finding.code.startsWith("RISKY_") || finding.code === "SHELL_TRUE").length;
  const invalid = findings.some(finding => ["SYNTAX", "ENTRY_POINT", "ANALYSIS_LIMIT"].includes(finding.code));
  const points = {
    correctness: correctness.length ? Math.round(60 * count(correctness) / correctness.length) : 0,
    quality: invalid ? 0 : Math.max(0, 20 - (findings.length - securityCount) * rubric.lint_penalty),
    security: invalid ? 0 : Math.max(0, 10 - securityCount * rubric.security_penalty),
    performance: performance.length ? Math.round(10 * count(performance) / performance.length) : 0,
  };
  const score = Object.values(points).reduce((total, value) => total + value, 0);
  return { score, points, status: !invalid && correctness.length > 0 && score >= rubric.pass_mark && count(correctness) === correctness.length ? "passed" : "failed" };
}

export function similarity(left: string[], right: string[]) {
  const first = new Set(left);
  const second = new Set(right);
  if (Math.min(first.size, second.size) < 24) return 0;
  const common = [...first].filter(token => second.has(token)).length;
  return common / (first.size + second.size - common);
}

export function docker(args: string[], payload?: unknown, timeout = 12000) {
  return new Promise<{ stdout: string; code: number | string; killed: boolean }>((resolve, reject) => {
    const process = execFile("docker", args, { timeout, maxBuffer: 2 * 1024 * 1024, windowsHide: true }, (error, stdout) => {
      if (error?.code === "ENOENT") return reject(new Error("Docker CLI is unavailable"));
      resolve({ stdout, code: error ? (error.code ?? "signal") : 0, killed: error?.killed ?? false });
    });
    process.stdin?.on("error", () => {});
    process.stdin?.end(payload === undefined ? undefined : JSON.stringify(payload));
  });
}

async function sandbox(runDocker: typeof docker, image: string, script: string, payload: unknown) {
  const name = "proof-eval-" + randomUUID();
  try {
    const result = await runDocker([
      "run", "--name", name, "--pull=never", "--interactive", "--log-driver=none",
      "--network=none", "--user=65532:65532", "--cap-drop=ALL", "--security-opt=no-new-privileges",
      "--read-only", "--tmpfs", "/tmp:rw,nosuid,nodev,noexec,size=8m", "--cpus=1",
      "--memory=128m", "--memory-swap=128m", "--pids-limit=24", "--init",
      "--env", "PYTHONHASHSEED=0", "--env", "TZ=UTC", "--env", "LC_ALL=C.UTF-8",
      "--ulimit", "cpu=2:3", "--ulimit", "nofile=64:64", "--ulimit", "core=0:0",
      image, "/engine/" + script,
    ], payload, 25000);
    if (result.killed && result.code !== "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
      throw new Error("The Docker evaluation command stopped responding");
    }
    if (result.code === 125 || result.code === 126 || result.code === 127) {
      const state = await runDocker(["inspect", "--format={{.State.Status}}:{{.State.Error}}", name], undefined, 2500);
      if (state.code !== 0 || state.stdout.trim() !== "exited:") {
        throw new Error("Docker could not start the evaluation container");
      }
    }
    return result;
  } finally {
    await runDocker(["rm", "-f", name], undefined, 3000).catch(() => {});
  }
}

function hitResourceLimit(code: number | string) {
  return code === 124 || code === 137 || code === 152 || code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER";
}

export async function evaluate(image: string, source: string, starter: string, fixtures: Fixture[], rubric: Rubric, fixtureHash: string, runDocker = docker, runtime: Runtime = "python") {
  const python = runtime === "python";
  const analysis = await sandbox(runDocker, image, python ? "inspect_source.py" : "inspect.cjs", { source, starter, runtime });
  if (analysis.code !== 0 && !hitResourceLimit(analysis.code)) {
    throw new Error("Static analyzer did not complete");
  }
  const inspection = analysis.code === 0
    ? analyzerOutput.parse(JSON.parse(analysis.stdout))
    : { findings: [{ code: "ANALYSIS_LIMIT", line: 1 } satisfies Finding], fingerprint: [] };
  const tests: CaseResult[] = [];
  for (const fixture of fixtures) {
    const { stdout, code } = await sandbox(runDocker, image, python ? "execute.py" : "execute.cjs", { source, input: fixture.input, runtime });
    let outcome: CaseResult["outcome"] = "runtime_error";
    if (hitResourceLimit(code)) outcome = "resource_limit";
    else if (code === 0) {
      try {
        outcome = isDeepStrictEqual(JSON.parse(stdout), fixture.expected) ? "pass" : "wrong_output";
      } catch {
        outcome = "runtime_error";
      }
    }
    tests.push({ kind: fixture.kind, name: fixture.name, outcome });
  }
  const { status, score, points } = grade(tests, inspection.findings, rubric);
  const findings = inspection.findings.slice(0, 30).map(finding => ({
    ...finding, file: runtimeDetails[runtime].filename,
    message: !python && finding.code === "ENTRY_POINT" ? "Export the entry point described in the challenge." : descriptions[finding.code],
  }));
  const result: Evidence = { tests, points, findings, findingCount: inspection.findings.length, rubric, fixtureHash };
  return { status, score, result, fingerprint: inspection.fingerprint };
}
