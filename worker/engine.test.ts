import test from "node:test";
import assert from "node:assert/strict";
import { docker, evaluate, grade, similarity, type CaseResult, type Rubric } from "./engine";
import { privateFixtures, type Fixture } from "./fixtures";
import { tasks } from "../lib/catalog";

const rubric: Rubric = { id: 1, label: "Python rubric v1", pass_mark: 75, lint_penalty: 2, security_penalty: 5 };
const cases: CaseResult[] = [
  { kind: "public", name: "example", outcome: "pass" },
  { kind: "hidden", name: "boundary", outcome: "pass" },
  { kind: "performance", name: "load", outcome: "pass" },
];

test("versioned score breakdown applies exact weights and penalties", () => {
  const gradeResult = grade(cases, [{ code: "LINE_LENGTH", line: 10 }, { code: "RISKY_IMPORT", line: 1 }], rubric);
  assert.deepEqual(gradeResult, { points: { correctness: 60, quality: 18, security: 5, performance: 10 }, score: 93, status: "passed" });
});

test("any failing correctness case blocks a pass even above the cutoff", () => {
  const expanded = [...cases, ...Array.from({ length: 10 }, () => cases[1])];
  expanded[1] = { ...expanded[1], outcome: "wrong_output" };
  const result = grade(expanded, [], rubric);
  assert.ok(result.score > rubric.pass_mark);
  assert.equal(result.status, "failed");
});

test("similarity uses set overlap and suppresses short matches", () => {
  const values = Array.from({ length: 30 }, (_, index) => String(index));
  assert.equal(similarity(values, values.slice(0, 10)), 0);
  assert.equal(similarity(values, values.slice().reverse()), 1);
  assert.equal(similarity(values, [...values.slice(0, 26), "x"]), 26 / 31);
});

test("Docker evaluates fixtures reproducibly and rejects a bad solution", { skip: !process.env.TEST_DOCKER }, async () => {
  const inspection = await docker(["image", "inspect", "--format", "{{.Id}}", "proof-of-work-python:local"]);
  assert.equal(inspection.code, 0);
  const image = inspection.stdout.trim();
  const challenge = tasks[1];
  const fixtures: Fixture[] = [...challenge.publicExamples.map(example => ({ ...example, kind: "public" as const })), ...privateFixtures[challenge.slug]];
  const reference = [
    "def solve(events):", "    seen, balances = set(), {}", "    duplicates = 0",
    "    for event in events:", "        if event['id'] in seen:", "            duplicates += 1", "            continue",
    "        seen.add(event['id'])", "        account = event['account']",
    "        balances[account] = balances.get(account, 0) + event['cents']",
    "    return dict(balances=balances, duplicates=duplicates)",
  ].join("\n");
  const good = await evaluate(image, reference, challenge.starter, fixtures, rubric, "fixture");
  const repeat = await evaluate(image, reference, challenge.starter, fixtures, rubric, "fixture");
  const bad = await evaluate(image, challenge.starter, challenge.starter, fixtures, rubric, "fixture");
  assert.equal(good.status, "passed");
  assert.equal(good.score, 100);
  assert.deepEqual(good, repeat);
  assert.equal(bad.status, "failed");
  assert.ok(bad.result.tests.some(check => check.outcome === "wrong_output"));
});
