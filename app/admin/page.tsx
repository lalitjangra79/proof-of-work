import { notFound, redirect } from "next/navigation";
import { ChevronDown, ScanLine } from "lucide-react";
import { isAdmin, session } from "@/lib/auth";
import { database } from "@/lib/db";
import { AdminForms } from "@/components/forms";
import { EmptyState } from "@/components/site";
import { Reveal } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";
import { reviewSubmission, type RubricOption } from "@/app/actions";

export default async function Admin() {
  const account = await session();
  if (!account) redirect("/sign-in?next=/admin");
  if (!isAdmin(account)) notFound();
  const [rubrics, reviews] = await Promise.all([
    database().query<RubricOption>("SELECT id, label FROM rubrics ORDER BY id DESC"),
    database().query<{ id: string; login: string; other_login: string; slug: string; similarity: number; source: string; other_source: string }>(`
      SELECT s.id, a.login, b.login AS other_login, s.slug, s.similarity, s.source, p.source AS other_source
      FROM submissions s JOIN submissions p ON p.id = s.similar_to
      JOIN accounts a ON a.id = s.account_id JOIN accounts b ON b.id = p.account_id
      WHERE s.review = 'pending' ORDER BY s.created_at, s.id LIMIT 20`),
  ]);
  return <Workspace>
    <WorkspaceIntro label="Administration" title="Evaluation workspace." action={
      <a className="button button-outline" href="#similarity-review"><ScanLine size={17} aria-hidden="true" /> Similarity review</a>
    }><p>Publish challenge versions, configure rubrics, and review similarity flags.</p></WorkspaceIntro>
    <div className="frame workspace-body admin-workspace">
      <AdminForms rubrics={rubrics.rows} />
      <section id="similarity-review" aria-labelledby="similarity-title">
        <div className="workspace-section-head">
          <h2 id="similarity-title">Similarity review</h2>
          {reviews.rows.length > 0 && <p className="workspace-count">{reviews.rows.length} pending shown</p>}
        </div>
        {reviews.rows.length ? <Reveal className="stack" stagger>{reviews.rows.map(review => <details className="panel review" key={review.id}>
          <summary>
            <span className="review-label"><strong>{review.slug}</strong><span>@{review.login}</span></span>
            <span className="tag review-similarity">{Math.round(review.similarity * 100)}% similar</span>
            <ChevronDown className="evidence-chevron" size={19} aria-hidden="true" />
          </summary>
          <div className="review-body">
            <div className="review-sources">
              <div><h3>@{review.login}</h3><pre tabIndex={0} aria-label={`Source from @${review.login}`}><code>{review.source}</code></pre></div>
              <div><h3>@{review.other_login}</h3><pre tabIndex={0} aria-label={`Source from @${review.other_login}`}><code>{review.other_source}</code></pre></div>
            </div>
            <form action={reviewSubmission} className="actions"><input type="hidden" name="id" value={review.id} />
              <button className="button button-outline" name="resolution" value="dismissed">Dismiss flag</button>
              <button className="button button-outline" name="resolution" value="confirmed">Confirm similarity</button>
            </form>
          </div>
        </details>)}</Reveal> : <EmptyState title="No pending reviews"><p>Submissions with high similarity will appear here.</p></EmptyState>}
      </section>
    </div>
  </Workspace>;
}
