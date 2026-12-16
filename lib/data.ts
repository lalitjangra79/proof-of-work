import { tasks, type Task } from "./catalog";
import { database } from "./db";
import type { Evidence } from "./evaluation";

export type Submission = {
  id: string; login?: string; title: string; skill: string; slug: string; task_version: number;
  status: "queued" | "running" | "passed" | "failed" | "error";
  source_sha: string; commit_sha: string | null; repo: string | null; score: number | null;
  engine_version: string | null; image_id: string | null; result: Evidence | null;
  created_at: Date; finished_at: Date | null; review: "pending" | "dismissed" | "confirmed" | null;
};
const records = `SELECT s.id, s.slug, s.task_version, s.status, s.source_sha, s.commit_sha, s.repo, s.score,
  s.engine_version, s.image_id, s.result, s.created_at, s.finished_at, s.review,
  t.info->>'title' AS title, t.info->>'skill' AS skill
  FROM submissions s JOIN tasks t ON t.slug = s.slug AND t.version = s.task_version`;

export async function catalog(): Promise<Task[]> {
  if (!process.env.DATABASE_URL) return tasks;
  const { rows } = await database().query<{ info: Task }>(`SELECT info FROM (
    SELECT DISTINCT ON (slug) slug, info FROM tasks ORDER BY slug, version DESC
  ) latest ORDER BY CASE slug WHEN 'repair-a-rest-api' THEN 0 WHEN 'reconcile-a-ledger' THEN 1 WHEN 'build-a-rate-limiter' THEN 2 ELSE 3 END, slug`);
  return rows.map(row => row.info);
}

export async function taskDetail(slug: string) {
  if (!process.env.DATABASE_URL) return tasks.find(task => task.slug === slug);
  const { rows } = await database().query<{ info: Task }>("SELECT info FROM tasks WHERE slug = $1 ORDER BY version DESC LIMIT 1", [slug]);
  return rows[0]?.info;
}

export async function submissions(accountId: string) {
  return (await database().query<Submission>(records + " WHERE s.account_id = $1 ORDER BY s.created_at DESC, s.id LIMIT 100", [accountId])).rows;
}

export async function submission(id: string, accountId: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return;
  return (await database().query<Submission>(records + " WHERE s.id = $1 AND s.account_id = $2", [id, accountId])).rows[0];
}

export type Match = { login: string; name: string; skills: string[]; best: number; verified: number };

export async function directory(skill: string, minimum: number) {
  if (!process.env.DATABASE_URL) return [];
  return (await database().query<Match>(`SELECT a.login, a.name,
      array_agg(DISTINCT t.info->>'skill') AS skills, max(s.score) AS best, count(DISTINCT s.slug)::int AS verified
    FROM accounts a JOIN submissions s ON s.account_id = a.id
    JOIN tasks t ON t.slug = s.slug AND t.version = s.task_version
    WHERE a.published AND s.status = 'passed' AND s.review IS DISTINCT FROM 'confirmed' AND s.score >= $2
      AND ($1 = '' OR strpos(lower(t.info->>'skill'), lower($1)) > 0 OR lower($1) = COALESCE(t.info->>'runtime', 'python'))
    GROUP BY a.id ORDER BY best DESC, a.login LIMIT 50`, [skill, minimum])).rows;
}

export async function profile(login: string) {
  if (!process.env.DATABASE_URL) return;
  const data = await database().query<{ id: string; login: string; name: string }>(
    "SELECT id, login, name FROM accounts WHERE login = $1 AND published", [login.toLowerCase()],
  );
  const account = data.rows[0];
  if (!account) return;
  const evidence = await database().query<Submission>(`SELECT * FROM (
    SELECT DISTINCT ON (slug) * FROM (${records} WHERE s.account_id = $1 AND s.status = 'passed' AND s.review IS DISTINCT FROM 'confirmed') evidence
    ORDER BY slug, score DESC, created_at DESC, id
  ) best ORDER BY score DESC, title`, [account.id]);
  return { ...account, evidence: evidence.rows };
}
