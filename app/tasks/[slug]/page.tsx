import { notFound } from "next/navigation";
import { ArrowDown, ArrowLeft, ChevronDown, Clock3, FileCode2, Github } from "lucide-react";
import { taskDetail } from "@/lib/data";
import { session } from "@/lib/auth";
import { runtimeDetails } from "@/lib/runtimes";
import { SolutionForm } from "@/components/forms";
import { MotionLink, Reveal } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";

export default async function TaskPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [task, account] = await Promise.all([taskDetail(slug), session()]);
  if (!task) notFound();

  return <Workspace>
    <WorkspaceIntro label={task.skill} title={task.title} action={
      <div className="actions challenge-nav">
        <MotionLink className="text-link" href="/tasks"><ArrowLeft size={16} aria-hidden="true" /> All challenges</MotionLink>
        <a href="#submit" className="button button-primary">Go to submission <ArrowDown size={16} aria-hidden="true" /></a>
      </div>
    }>
      <p>{task.summary}</p>
      <ul className="pill-row challenge-meta" aria-label="Challenge details">
        <li className="tag">{runtimeDetails[task.runtime ?? "python"].label}</li><li className="tag">{task.difficulty}</li>
        <li className="tag"><Clock3 size={14} aria-hidden="true" /> {task.minutes} min</li>
        <li className="tag">Version {task.version}</li>
      </ul>
    </WorkspaceIntro>
    <div className="frame workspace-body challenge-workspace">
      <div className="stack">
        <section className="panel workspace-enter challenge-brief" aria-labelledby="brief-title">
          <h2 id="brief-title">The brief</h2>
          <p>{task.brief}</p>
        </section>
        <Reveal className="panel challenge-examples">
          <div className="workspace-section-head">
            <h2>Public test cases</h2>
            {task.publicExamples.length > 0 && <p className="workspace-count">{task.publicExamples.length} {task.publicExamples.length === 1 ? "example" : "examples"}</p>}
          </div>
          {task.publicExamples.length ? task.publicExamples.map((example, index) => <details className="challenge-example" key={example.name + index} open={index === 0}>
            <summary>{example.name}<ChevronDown className="evidence-chevron" size={17} aria-hidden="true" /></summary>
            <div className="example-code-grid">
              <div><h3>Input</h3><pre tabIndex={0} aria-label={example.name + " input"}><code>{JSON.stringify(example.input, null, 2)}</code></pre></div>
              <div><h3>Expected output</h3><pre tabIndex={0} aria-label={example.name + " expected output"}><code>{JSON.stringify(example.expected, null, 2)}</code></pre></div>
            </div>
          </details>) : <p>No examples have been published for this version.</p>}
        </Reveal>
      </div>
      <section id="submit" className="challenge-submission workspace-enter" aria-labelledby="submission-title">
        {account ? <SolutionForm slug={task.slug} version={task.version} starter={task.starter} runtime={task.runtime} /> :
          <div className="panel submission-gate">
            <div className="submission-icon"><FileCode2 size={20} aria-hidden="true" /></div>
            <h2 id="submission-title">Submit your solution</h2>
            <p>Sign in with GitHub to paste your solution or import it from a pinned commit.</p>
            <MotionLink className="button button-primary" href={"/sign-in?next=/tasks/" + slug}><Github size={17} aria-hidden="true" /> Sign in to submit</MotionLink>
            <details className="challenge-example">
              <summary>View starter code<ChevronDown className="evidence-chevron" size={17} aria-hidden="true" /></summary>
              <div className="example-code-grid"><pre tabIndex={0} aria-label="Starter code"><code>{task.starter}</code></pre></div>
            </details>
          </div>}
      </section>
    </div>
  </Workspace>;
}
