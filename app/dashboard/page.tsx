import { redirect } from "next/navigation";
import { ArrowUpRight, Globe, LockKeyhole } from "lucide-react";
import { changeVisibility, signOut } from "@/app/actions";
import { session } from "@/lib/auth";
import { submissions } from "@/lib/data";
import { EmptyState, Forward } from "@/components/site";
import { formatDate, Status } from "@/components/evidence";
import { RefreshProgress } from "@/components/forms";
import { MotionLink, Reveal } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";

export default async function Dashboard() {
  const account = await session();
  if (!account) redirect("/sign-in?next=/dashboard");

  const history = await submissions(account.id);
  const active = history.some(record => record.status === "queued" || record.status === "running");
  const VisibilityIcon = account.published ? Globe : LockKeyhole;

  return <Workspace>
    <WorkspaceIntro label="Candidate dashboard" title={account.name} identity
      action={history.length ? <MotionLink className="button button-primary" href="/tasks">Explore challenges <Forward /></MotionLink> : undefined}>
      <p className="identity-handle">@{account.login}</p>
    </WorkspaceIntro>
    <RefreshProgress active={active} />
    <div className="frame workspace-body dashboard-workspace">
      <aside className="panel workspace-visibility workspace-enter" aria-labelledby="visibility-title">
        <div className="visibility-state"><VisibilityIcon size={16} aria-hidden="true" />{account.published ? "Public" : "Private"}</div>
        <h2 id="visibility-title">Profile visibility</h2>
        <p>{account.published ? "Your passing evidence is visible in the employer directory." : "Publish your profile to share passing results with employers."}</p>
        {account.published && <MotionLink className="text-link" href={"/people/" + account.login}>View public profile <ArrowUpRight size={16} aria-hidden="true" /></MotionLink>}
        <div className="visibility-actions">
          <form action={changeVisibility}>
            <button name="visibility" value={account.published ? "private" : "public"} className={"button " + (account.published ? "button-outline" : "button-primary")}>{account.published ? "Make private" : "Publish profile"}</button>
          </form>
          <form action={signOut}><button className="button button-outline">Sign out</button></form>
        </div>
      </aside>
      <section aria-labelledby="submissions-title">
        <div className="workspace-section-head">
          <h2 id="submissions-title">Submissions</h2>
          {history.length > 0 && <p className="workspace-count">{history.length} shown</p>}
        </div>
        {history.length ? <Reveal className="run-list workspace-enter" stagger>
          {history.map(record => <MotionLink className="run-row dashboard-run" key={record.id} href={"/submissions/" + record.id}>
            <div><strong>{record.title}</strong><p>{formatDate(record.created_at)} · Version {record.task_version}</p></div>
            <Status status={record.status} />
            <span className="workspace-score">
              {record.score === null ? <><span aria-hidden="true">—</span><span className="sr-only">Score unavailable</span></> : <>{record.score}<small>/100</small></>}
            </span>
            <ArrowUpRight className="workspace-arrow" size={16} aria-hidden="true" />
          </MotionLink>)}
        </Reveal> : <EmptyState title="No evaluations yet">
          <p>Submit a challenge to see results and build evidence for your profile.</p>
          <MotionLink className="button button-primary" href="/tasks">Choose a challenge <Forward /></MotionLink>
        </EmptyState>}
      </section>
    </div>
  </Workspace>;
}
