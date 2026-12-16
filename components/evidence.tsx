import { dimensions } from "@/lib/catalog";
import type { Submission } from "@/lib/data";

export function Status({ status }: { status: Submission["status"] }) {
  return <span className={"status status-" + status}><span aria-hidden="true" />{status}</span>;
}

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
export const formatDate = (value: Date) => date.format(value);

export function EvidenceDetails({ submission, owner = false }: { submission: Submission; owner?: boolean }) {
  const { result } = submission;
  if (!result) return null;
  const summarize = (kind: "public" | "hidden" | "performance") => {
    const cases = result.tests.filter(test => test.kind === kind);
    return cases.filter(test => test.outcome === "pass").length + " / " + cases.length;
  };
  return <div className="evidence-content">
    <div className="score-breakdown" role="group" aria-label="Score breakdown">{dimensions.map(dimension => <div key={dimension.key}>
      <span>{dimension.title}</span><strong>{result.points[dimension.key]}/{dimension.weight}</strong>
      <progress max={dimension.weight} value={result.points[dimension.key]} aria-label={dimension.title} />
    </div>)}</div>
    <dl className="evidence-meta">
      <div><dt>Public tests</dt><dd>{summarize("public")}</dd></div>
      <div><dt>Hidden tests</dt><dd>{summarize("hidden")}</dd></div>
      <div><dt>Workload tests</dt><dd>{summarize("performance")}</dd></div>
      <div><dt>Task version</dt><dd>v{submission.task_version}</dd></div>
      <div><dt>Rubric</dt><dd>{result.rubric.label} (#{result.rubric.id})</dd></div>
      <div><dt>Passing rule</dt><dd>{result.rubric.pass_mark}+ and all correctness tests</dd></div>
      <div><dt>Engine version</dt><dd>{submission.engine_version}</dd></div>
      <div><dt>Sandbox image</dt><dd><code>{submission.image_id}</code></dd></div>
      <div><dt>Fixture SHA-256</dt><dd><code>{result.fixtureHash}</code></dd></div>
      <div><dt>Source SHA-256</dt><dd><code>{submission.source_sha}</code></dd></div>
      {submission.commit_sha && <div><dt>Git commit</dt><dd><a href={"https://github.com/" + submission.repo + "/commit/" + submission.commit_sha}><code>{submission.commit_sha}</code></a></dd></div>}
    </dl>
    {owner && <>
      <h3>Public case results</h3><ul className="result-list">{result.tests.filter(test => test.kind === "public").map((test, index) =>
        <li key={test.name + index}><span>{test.name}</span><strong data-outcome={test.outcome}>{test.outcome.replaceAll("_", " ")}</strong></li>)}</ul>
      <h3>Static analysis</h3>
      {result.findings.length ? <ul className="finding-list">{result.findings.map(finding =>
        <li key={finding.code + finding.line}><code>{finding.file}:{finding.line}</code> {finding.message}</li>)}</ul> :
        <p>No findings from this version of the static analyzer.</p>}
      {result.findingCount > result.findings.length && <p>Showing {result.findings.length} of {result.findingCount} findings.</p>}
      {Boolean(result.aiNotes?.length) && <><h3>AI feedback</h3><ul className="finding-list">{result.aiNotes?.map((note, index) =>
        <li key={index}><code>{note.file}:{note.line}</code> {note.message}</li>)}</ul></>}
    </>}
  </div>;
}
