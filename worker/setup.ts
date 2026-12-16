import { readFile } from "node:fs/promises";
import { database, sha256 } from "../lib/db";
import { tasks } from "../lib/catalog";
import { runtimeDetails, runtimes } from "../lib/runtimes";
import { privateFixtures } from "./fixtures";

async function setup() {
  const pool = database();
  const sql = await readFile("db/schema.sql", "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(2018502621)");
    await client.query(sql);
    for (const runtime of runtimes) {
      await client.query(`INSERT INTO rubrics (label, pass_mark, lint_penalty, security_penalty)
        VALUES ($1, 75, 2, 5) ON CONFLICT (label) DO NOTHING`, [runtimeDetails[runtime].label + " rubric v1"]);
    }
    for (const task of tasks) {
      const fixtures = JSON.stringify([
        ...task.publicExamples.map(example => ({ ...example, kind: "public" })),
        ...privateFixtures[task.slug],
      ]);
      await client.query(`INSERT INTO tasks (slug, version, info, fixtures, fixture_hash, rubric_id)
        VALUES ($1, $2, $3, $4, $5, (SELECT id FROM rubrics WHERE label = $6))
        ON CONFLICT (slug, version) DO NOTHING`, [
        task.slug, task.version, task, fixtures, sha256(fixtures), runtimeDetails[task.runtime ?? "python"].label + " rubric v1",
      ]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
  console.log("Database initialized.");
}
void setup().catch(error => { console.error(error); process.exitCode = 1; });
