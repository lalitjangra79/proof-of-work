import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Check } from "lucide-react";
import { session } from "@/lib/auth";
import { submission, type Submission } from "@/lib/data";
import { EvidenceDetails, formatDate, Status } from "@/components/evidence";
import { RefreshProgress } from "@/components/forms";
import { MotionLink, Reveal } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";

const descriptions: Record<Submission["status"], string> = {
  queued: "Waiting for an evaluation worker. This page updates automatically.",
  running: "The worker is running checks in isolated containers. This page updates automatically.",
  passed: "This submission met the rubric’s passing rule.",
  failed: "This submission fell short of the rubric’s passing rule.",
  error: "The evaluator encountered an infrastructure error. You can resubmit from the challenge.",
};

export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await session();
  if (!account) redirect("/sign-in");
  const record = await submission((await params).id, account.id);
  if (!record) notFound();
  const active = record.status === "queued" || record.status === "running";
  const stage = record.status === "queued" ? 0 : record.status === "running" ? 1 : 2;

  return <Workspace>
    <WorkspaceIntro label="Evaluation result" title={record.title} action={
      <MotionLink className="text-link" href="/dashboard"><ArrowLeft size={16} aria-hidden="true" /> Dashboard</MotionLink>
    }>
      <p>Version {record.task_version} · Submitted {formatDate(record.created_at)}</p>
    </WorkspaceIntro>
    <div className="frame workspace-body evaluation-workspace">
      <RefreshProgress active={active} />
      <section className="panel evaluation-overview workspace-enter" aria-labelledby="evaluation-status-title" data-evaluation-status={record.status}>
        <div className="evaluation-summary" aria-live="polite" aria-atomic="true">
          <div className="evaluation-summary-copy">
            <h2 id="evaluation-status-title">Evaluation status</h2>
            <Status status={record.status} />
            <p>{descriptions[record.status]}</p>
          </div>
          <div className={"evaluation-score evaluation-score-" + record.status}>
            <p>Score</p>
            <strong>{record.score === null ? <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></> : <>{record.score}<small>/100</small></>}</strong>
          </div>
        </div>
        <ol className="evaluation-stages" aria-label="Evaluation stages">
          {["Queued", "Running", record.status === "error" ? "Error" : "Result"].map((label, index) =>
            <li key={label} className={index < stage ? "stage-done" : index === stage ? "stage-current" : undefined} aria-current={index === stage ? "step" : undefined}>
              <span className="stage-indicator" aria-hidden="true">{index < stage && <Check size={12} />}</span>
              {label}
            </li>,
          )}
        </ol>
        {record.review === "pending" && <p className="evaluation-notice">This submission has a similarity flag awaiting human review. The technical score is recorded.</p>}
        {record.review === "confirmed" && <p className="evaluation-notice">A reviewer confirmed the similarity flag. This evidence is excluded from your public profile.</p>}
      </section>
      {record.result && <Reveal className="panel evaluation-evidence">
        <h2>Evaluation evidence</h2>
        <EvidenceDetails submission={record} owner />
      </Reveal>}
      {!active && <div className="evaluation-return"><MotionLink className="button button-outline" href={"/tasks/" + record.slug}>Back to challenge <ArrowUpRight size={16} aria-hidden="true" /></MotionLink></div>}
    </div>
  </Workspace>;
}
