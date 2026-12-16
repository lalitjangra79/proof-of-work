import { ArrowUpRight, Search } from "lucide-react";
import { directory } from "@/lib/data";
import { EmptyState } from "@/components/site";
import { MotionLink, Reveal } from "@/components/motion";
import { IdentityMark, Workspace, WorkspaceIntro } from "@/components/workspace";

export default async function Employers({ searchParams }: { searchParams: Promise<{ skill?: string; minimum?: string }> }) {
  const params = await searchParams;
  const skill = typeof params.skill === "string" ? params.skill.trim().slice(0, 60) : "";
  const minimum = typeof params.minimum === "string" && /^\d{1,3}$/.test(params.minimum) ? Math.min(100, Number(params.minimum)) : 0;
  const matches = await directory(skill, minimum);
  const filtered = Boolean(skill || minimum);

  return <Workspace>
    <WorkspaceIntro label="Employer directory" title="Find proven skills.">
      <p>Search public profiles by demonstrated skills and open the evaluation evidence behind each score.</p>
    </WorkspaceIntro>
    <div className="frame workspace-body">
      <form className="panel search-form workspace-search workspace-enter" action="/employers" role="search" aria-label="Candidate search">
        <label>Skill<input name="skill" defaultValue={skill} placeholder="e.g. API Engineering or Python" maxLength={60} /></label>
        <label>Minimum score<input name="minimum" type="number" min={0} max={100} defaultValue={minimum || undefined} placeholder="0–100" /></label>
        <button className="button button-primary"><Search size={16} aria-hidden="true" /> Search candidates</button>
      </form>
      <section aria-labelledby="candidates-title">
        <div className="workspace-section-head">
          <h2 id="candidates-title">{filtered ? "Search results" : "Public profiles"}</h2>
          {matches.length > 0 && <p className="workspace-count">{matches.length} shown</p>}
        </div>
        {matches.length ? <Reveal className="run-list workspace-enter" stagger>
          {matches.map(match => <MotionLink className="run-row directory-row workspace-candidate" key={match.login} href={"/people/" + match.login}>
            <IdentityMark name={match.name} />
            <div className="workspace-candidate-info">
              <h3>{match.name}</h3>
              <p>@{match.login} · {match.verified} verified {match.verified === 1 ? "challenge" : "challenges"}</p>
              <div className="pill-row">{match.skills.map(value => <span className="tag" key={value}>{value}</span>)}</div>
            </div>
            <div className="candidate-score"><span className="workspace-score">{match.best}<small>/100</small></span><span>{filtered ? "Best matching score" : "Best score"}</span></div>
            <ArrowUpRight className="workspace-arrow" size={19} aria-hidden="true" />
          </MotionLink>)}
        </Reveal> : <EmptyState title={filtered ? "No matching profiles" : "No public profiles yet"}>
          <p>{filtered ? "Try a different skill or lower the minimum score." : "Public results appear here after candidates pass a challenge and publish their profile."}</p>
          {filtered && <MotionLink className="text-link" href="/employers">Clear filters</MotionLink>}
        </EmptyState>}
      </section>
    </div>
  </Workspace>;
}
