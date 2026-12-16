import { z } from "zod";
import { database } from "../db";
import type { Task } from "../catalog";
import type { Evidence, Fixture, Rubric } from "../evaluation";
import { runtimeDetails, type Runtime } from "../runtimes";
import { evaluate, similarity } from "./engine";

export type Job = { id: string; account_id: string; slug: string; source: string; info: Task; fixtures: Fixture[]; fixture_hash: string; rubric: Rubric; runtime: Runtime; image_id: string };
export type EvaluationTarget = { image: string; version: string };

export async function claim(lease: string, targets: Partial<Record<Runtime, EvaluationTarget>>, id: string | null = null) {
  const pool = database();
  await pool.query(`UPDATE submissions SET status = CASE WHEN attempts < 3 THEN 'queued' ELSE 'error' END,
    finished_at = CASE WHEN attempts < 3 THEN NULL ELSE now() END, lease_until = NULL, lease_token = NULL
    WHERE status = 'running' AND lease_until < now() AND ($1::uuid IS NULL OR id = $1)`, [id]);
  const { rows } = await pool.query<Job>(`WITH job AS (
      SELECT s.id, COALESCE(t.info->>'runtime', 'python') AS runtime
      FROM submissions s JOIN tasks t ON t.slug = s.slug AND t.version = s.task_version
      WHERE s.status = 'queued' AND ($3::uuid IS NULL OR s.id = $3)
        AND $2::jsonb ? COALESCE(t.info->>'runtime', 'python')
      ORDER BY s.created_at, s.id FOR UPDATE OF s SKIP LOCKED LIMIT 1
    ), claimed AS (
      UPDATE submissions s SET status = 'running', attempts = s.attempts + 1, lease_token = $1,
        lease_until = now() + interval '5 minutes',
        engine_version = ($2::jsonb -> job.runtime) ->> 'version',
        image_id = ($2::jsonb -> job.runtime) ->> 'image'
      FROM job WHERE s.id = job.id RETURNING s.*, job.runtime
    )
    SELECT s.id, s.account_id, s.slug, s.source, s.runtime, s.image_id, t.info, t.fixtures, t.fixture_hash, to_jsonb(r) AS rubric
    FROM claimed s JOIN tasks t ON t.slug = s.slug AND t.version = s.task_version
      JOIN rubrics r ON r.id = t.rubric_id`, [lease, JSON.stringify(targets), id]);
  return rows[0];
}

async function persist(job: Job, lease: string, evaluation: Awaited<ReturnType<typeof evaluate>>) {
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [job.slug]);
    const matches = await client.query<{ id: string; fingerprint: string[] }>(`SELECT id, fingerprint
      FROM submissions WHERE slug = $1 AND account_id <> $2 AND cardinality(fingerprint) >= 24
        AND fingerprint && $3::text[] ORDER BY created_at, id`, [job.slug, job.account_id, evaluation.fingerprint]);
    let nearest: { id: string; ratio: number } | undefined;
    for (const match of matches.rows) {
      const ratio = similarity(evaluation.fingerprint, match.fingerprint);
      if (ratio >= 0.82 && (!nearest || ratio > nearest.ratio)) nearest = { id: match.id, ratio };
    }
    const update = await client.query(`UPDATE submissions SET status = $3, score = $4, result = $5,
      fingerprint = $6, review = $7, similar_to = $8, similarity = $9, finished_at = now(), lease_token = NULL, lease_until = NULL
      WHERE id = $1 AND lease_token = $2 AND status = 'running'`, [
      job.id, lease, evaluation.status, evaluation.score, evaluation.result, evaluation.fingerprint,
      nearest ? "pending" : null, nearest?.id ?? null, nearest?.ratio ?? null,
    ]);
    await client.query("COMMIT");
    return update.rowCount === 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const notes = z.object({ notes: z.array(z.object({
  line: z.number().int().positive(), message: z.string().min(1).max(350),
})).max(6) });

async function explain(job: Job, result: Evidence) {
  const { OPENAI_API_KEY: key, OPENAI_MODEL: model } = process.env;
  if (!key || !model || !result.findings.length) return;
  // The model receives enumerated diagnostic data, never code, test data, or user-supplied prose.
  const findings = result.findings.slice(0, 6).map(({ code, line }) => ({ code, line }));
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      model, store: false, max_output_tokens: 850,
      instructions: `Explain the provided ${runtimeDetails[job.runtime].label} diagnostic codes using neutral, actionable suggestions. Use only provided lines. Return only a JSON object with notes, an array of objects containing line and message. You are advisory and cannot change grades.`,
      input: JSON.stringify(findings),
    }),
  });
  if (!response.ok) return;
  const body = await response.json() as { output?: { content?: { type: string; text?: string }[] }[] };
  const output = body.output?.flatMap(item => item.content ?? []).find(item => item.type === "output_text")?.text;
  if (!output) return;
  const parsed = notes.safeParse(JSON.parse(output));
  if (!parsed.success) return;
  const aiNotes = parsed.data.notes.filter(note => findings.some(finding => finding.line === note.line))
    .map(note => ({ ...note, file: runtimeDetails[job.runtime].filename }));
  await database().query("UPDATE submissions SET result = result || $2::jsonb WHERE id = $1 AND result IS NOT NULL",
    [job.id, JSON.stringify({ aiNotes })]);
}

export async function runEvaluation(
  job: Job,
  lease: string,
  calculate: (job: Job) => ReturnType<typeof evaluate>,
  retry: boolean,
) {
  const heartbeat = setInterval(() => {
    database().query(`UPDATE submissions SET lease_until = now() + interval '5 minutes'
      WHERE id = $1 AND lease_token = $2 AND status = 'running'`, [job.id, lease])
      .catch(() => console.warn(job.id, "Evaluation lease renewal failed"));
  }, 30000).unref();
  try {
    const evaluation = await calculate(job);
    if (await persist(job, lease, evaluation)) {
      console.log(job.id, evaluation.status, evaluation.score);
      await explain(job, evaluation.result).catch(() => console.warn(job.id, "Advisory feedback unavailable"));
    }
    return true;
  } catch (error) {
    console.error(job.id, "Evaluation infrastructure error", error instanceof Error ? error.name : "UnknownError");
    const { rows } = await database().query<{ status: string }>(`UPDATE submissions SET
      status = CASE WHEN $3 AND attempts < 3 THEN 'queued' ELSE 'error' END,
      finished_at = CASE WHEN $3 AND attempts < 3 THEN NULL ELSE now() END,
      lease_token = NULL, lease_until = NULL
      WHERE id = $1 AND lease_token = $2 RETURNING status`, [job.id, lease, retry]);
    return rows[0]?.status !== "queued";
  } finally {
    clearInterval(heartbeat);
  }
}
