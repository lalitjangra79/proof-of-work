import type { Metadata } from "next";
import { catalog } from "@/lib/data";
import { EmptyState, TaskCard } from "@/components/site";
import { Reveal } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";

export const metadata: Metadata = { title: "Challenges" };

export default async function Tasks() {
  const challenges = await catalog();
  return <Workspace>
    <WorkspaceIntro label="Challenge catalog" title="Take on real work.">
      <p>Practice Python, JavaScript, or React and get a verified score for your solution.</p>
    </WorkspaceIntro>
    <section className="frame workspace-body" aria-labelledby="catalog-title">
      <div className="workspace-section-head">
        <h2 id="catalog-title">Available challenges</h2>
        <p className="workspace-count">{challenges.length} available</p>
      </div>
      {challenges.length ? <Reveal className="task-grid workspace-feed catalog-grid" stagger>
        {challenges.map(task => <TaskCard task={task} key={task.slug} />)}
      </Reveal> : <EmptyState title="No challenges published"><p>Check back for new challenges.</p></EmptyState>}
    </section>
  </Workspace>;
}
