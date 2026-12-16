import type { SourceFile } from "./runtimes";

export type CaseKind = "public" | "hidden" | "performance";
export type Fixture = { name: string; kind: CaseKind; input: unknown; expected: unknown };

export type CaseResult = {
  kind: CaseKind;
  name: string;
  outcome: "pass" | "wrong_output" | "resource_limit" | "runtime_error";
};

export type Rubric = { id: number; label: string; pass_mark: number; lint_penalty: number; security_penalty: number };

export type Evidence = {
  tests: CaseResult[];
  points: { correctness: number; quality: number; security: number; performance: number };
  rubric: Rubric;
  fixtureHash: string;
  findings: { code: string; line: number; file: SourceFile; message: string }[];
  findingCount: number;
  aiNotes?: { line: number; file: SourceFile; message: string }[];
};
