import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { profile } from "@/lib/data";
import { EvidenceDetails } from "@/components/evidence";
import { EmptyState } from "@/components/site";
import { MotionLink, Reveal } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";

export default async function PublicProfile({ params }: { params: Promise<{ login: string }> }) {
  const candidate = await profile((await params).login);
  if (!candidate) notFound();
  const skills = [...new Set(candidate.evidence.map(record => record.skill))];

  return <Workspace>
    <WorkspaceIntro label="Public skill profile" title={candidate.name} identity
      action={<MotionLink className="text-link" href="/employers"><ArrowLeft size={16} aria-hidden="true" /> Employer directory</MotionLink>}>
      <p className="identity-handle">@{candidate.login}</p>
    </WorkspaceIntro>
    <div className="frame workspace-body">
      {candidate.evidence.length ? <div className="profile-workspace">
        <aside className="panel profile-skills workspace-enter" aria-labelledby="profile-skills-title">
          <h2 id="profile-skills-title">Verified skills</h2>
          <ul>{skills.map(skill => <li className="tag" key={skill}>{skill}</li>)}</ul>
        </aside>
        <section aria-labelledby="profile-evidence-title">
          <div className="workspace-section-head">
            <h2 id="profile-evidence-title">Evaluation evidence</h2>
            <p className="workspace-count">{candidate.evidence.length} {candidate.evidence.length === 1 ? "challenge" : "challenges"}</p>
          </div>
          <Reveal className="stack workspace-enter" stagger>
            {candidate.evidence.map(record => <details className="panel valid-evidence workspace-evidence" key={record.id} open={candidate.evidence.length === 1}>
              <summary>
                <span><span className="evidence-title">{record.title}</span><span className="tag">{record.skill}</span></span>
                <span className="workspace-score">{record.score}<small>/100</small></span>
                <ChevronDown className="evidence-chevron" size={19} aria-hidden="true" />
              </summary>
              <EvidenceDetails submission={record} />
            </details>)}
          </Reveal>
        </section>
      </div> : <EmptyState title="No passing evaluations"><p>Verified skills appear here after this candidate passes a challenge.</p></EmptyState>}
    </div>
  </Workspace>;
}
