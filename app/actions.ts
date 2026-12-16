"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cookieOptions, isAdmin, session, sessionCookie } from "@/lib/auth";
import { database, sha256 } from "@/lib/db";
import { notifyEvaluator } from "@/lib/evaluator/queue";
import { loadGitHubSource, maxSourceBytes } from "@/lib/github";
import type { Task } from "@/lib/catalog";
import { runtimeDetails, runtimes } from "@/lib/runtimes";
import type { Runtime } from "@/lib/runtimes";

export type ActionState = { error?: string; success?: string };
export type RubricOption = { id: number; label: string };

export async function signOut() {
  const store = await cookies();
  const token = store.get(sessionCookie)?.value;
  if (token && process.env.DATABASE_URL) await database().query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
  store.set(sessionCookie, "", { ...cookieOptions(), maxAge: 0 });
  redirect("/");
}

export async function submitSolution(slug: string, version: number, _state: ActionState, form: FormData): Promise<ActionState> {
  const account = await session();
  if (!account) return { error: "Sign in with GitHub to queue an evaluation." };
  const mode = form.get("mode");
  if (mode !== "paste" && mode !== "github") return { error: "Choose how to submit your solution." };
  const pool = database();
  const { rows: [task] } = await pool.query<{ runtime: Runtime | null }>(
    "SELECT info->>'runtime' AS runtime FROM tasks WHERE slug = $1 AND version = $2", [slug, version],
  );
  if (!task) return { error: "This task version is unavailable. Open the task again." };
  const runtime = task.runtime ?? "python";
  const { filename } = runtimeDetails[runtime];
  let source = String(form.get("source") ?? "");
  let commit: string | null = null;
  let repo: string | null = null;
  if (mode === "github") {
    try {
      ({ source, commit, repo } = await loadGitHubSource(String(form.get("repository") ?? "").trim(), String(form.get("commit") ?? "").trim(), account, filename));
    } catch (error) {
      return { error: error instanceof z.ZodError ? "GitHub returned an unexpected response." :
        error instanceof Error ? error.message : "GitHub could not import that solution." };
    }
  }
  if (!source.trim() || source.includes("\0") || Buffer.byteLength(source) > maxSourceBytes) {
    return { error: "Enter UTF-8 source between 1 and 80,000 bytes." };
  }
  const id = randomUUID();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM accounts WHERE id = $1 FOR UPDATE", [account.id]);
    const { rows } = await client.query<{ active: number; hourly: number }>(`SELECT
      count(*) FILTER (WHERE status IN ('queued', 'running'))::int AS active,
      count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS hourly
      FROM submissions WHERE account_id = $1 AND (status IN ('queued','running') OR created_at > now() - interval '1 hour')`, [account.id]);
    if (rows[0].active >= 2 || rows[0].hourly >= 12) {
      await client.query("ROLLBACK");
      return { error: "Your evaluation limit is reached. Wait for a run to finish or try again later." };
    }
    await client.query(`INSERT INTO submissions (id, account_id, slug, task_version, source, source_kind, source_sha, commit_sha, repo)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [id, account.id, slug, version, source, mode, sha256(source), commit, repo]);
    // Publish while the insert can still roll back. A fast consumer retries until the row is visible.
    await notifyEvaluator(id, runtime);
    await client.query("COMMIT");
  } catch {
    await client.query("ROLLBACK");
    return { error: "The submission could not be queued. Try again." };
  } finally {
    client.release();
  }
  redirect("/submissions/" + id);
}

export async function changeVisibility(form: FormData) {
  const account = await session();
  if (!account) redirect("/sign-in");
  await database().query("UPDATE accounts SET published = $2 WHERE id = $1", [account.id, form.get("visibility") === "public"]);
  revalidatePath("/dashboard");
  revalidatePath("/people/" + account.login);
  revalidatePath("/employers");
}

const newRubric = z.object({
  label: z.string().trim().min(3).max(100),
  pass: z.coerce.number().int().min(60).max(100),
  lint: z.coerce.number().int().min(1).max(20),
  security: z.coerce.number().int().min(1).max(10),
});

export async function createRubric(_state: ActionState, form: FormData): Promise<ActionState & { rubric?: RubricOption }> {
  const account = await session();
  if (!account || !isAdmin(account)) return { error: "Admin access required." };
  const parsed = newRubric.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Provide a unique label, passing score from 60–100, lint penalty from 1–20, and security penalty from 1–10." };
  const { label, pass, lint, security } = parsed.data;
  const { rows: [rubric] } = await database().query<RubricOption>(
    `INSERT INTO rubrics (label, pass_mark, lint_penalty, security_penalty)
    VALUES ($1, $2, $3, $4) ON CONFLICT (label) DO NOTHING RETURNING id, label`,
    [label, pass, lint, security],
  );
  if (!rubric) return { error: "That rubric label already exists. Use a distinct version label." };
  revalidatePath("/admin");
  return { success: "Rubric version created.", rubric };
}

const jsonValue = z.json();
const fixtureSchema = z.array(z.object({
  kind: z.enum(["public", "hidden", "performance"]), name: z.string().trim().min(1).max(100),
  input: jsonValue, expected: jsonValue,
})).min(3).max(24);

export async function createTask(_state: ActionState, form: FormData): Promise<ActionState> {
  const account = await session();
  if (!account || !isAdmin(account)) return { error: "Admin access required." };
  const read = (key: string) => String(form.get(key) ?? "").trim();
  const slug = read("slug");
  const title = read("title");
  const summary = read("summary");
  const brief = read("brief");
  const skill = read("skill");
  const difficulty = read("difficulty");
  const starter = read("starter");
  const runtime = z.enum(runtimes).safeParse(read("runtime") || "python");
  const minutes = Number(read("minutes"));
  const rubricId = Number(read("rubric"));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60
    || !title || title.length > 100 || !summary || summary.length > 240 || !brief || brief.length > 9000
    || !skill || skill.length > 60 || !runtime.success || !starter || starter.includes("\0") || Buffer.byteLength(starter) > maxSourceBytes
    || !["Introductory", "Intermediate", "Advanced"].includes(difficulty)
    || !Number.isInteger(minutes) || minutes < 1 || minutes > 480 || !Number.isSafeInteger(rubricId) || rubricId < 1) {
    return { error: "Complete the task fields using the lengths and ranges shown." };
  }
  let raw: unknown;
  try { raw = JSON.parse(read("fixtures")); } catch { return { error: "Fixtures must be a valid JSON array." }; }
  const fixtures = fixtureSchema.safeParse(raw);
  if (!fixtures.success || new Set(fixtures.data.map(item => item.kind)).size !== 3) {
    return { error: "Provide 3–24 named fixtures, including at least one public, hidden, and performance case, each with input and expected JSON." };
  }
  const serialized = JSON.stringify(fixtures.data);
  if (Buffer.byteLength(serialized) > 200_000 || fixtures.data.some(item => Buffer.byteLength(JSON.stringify(item.expected)) > 200_000)) {
    return { error: "Keep the fixture document under 200,000 bytes." };
  }
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [slug]);
    const edition = await client.query<{ version: number }>("SELECT COALESCE(max(version), 0) + 1 AS version FROM tasks WHERE slug = $1", [slug]);
    const version = edition.rows[0].version;
    const publicExamples = fixtures.data.filter(item => item.kind === "public").map(({ name, input, expected }) => ({ name, input, expected }));
    const info: Task = { slug, version, title, summary, brief, skill, runtime: runtime.data, difficulty, starter, minutes, publicExamples };
    await client.query("INSERT INTO tasks VALUES ($1, $2, $3, $4, $5, $6)", [slug, version, info, serialized, sha256(serialized), rubricId]);
    await client.query("COMMIT");
    revalidatePath("/tasks");
    revalidatePath("/tasks/" + slug);
    return { success: "Published " + slug + " v" + version + "." };
  } catch {
    await client.query("ROLLBACK");
    return { error: "The task version could not be saved. Verify that the rubric exists." };
  } finally {
    client.release();
  }
}

export async function reviewSubmission(form: FormData) {
  const account = await session();
  if (!account || !isAdmin(account)) return;
  const id = String(form.get("id"));
  const resolution = form.get("resolution");
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || (resolution !== "dismissed" && resolution !== "confirmed")) return;
  await database().query("UPDATE submissions SET review = $2 WHERE id = $1 AND review = 'pending'", [id, resolution]);
  revalidatePath("/admin");
}
