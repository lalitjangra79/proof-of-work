import { notFound, redirect } from "next/navigation";
import { isAdmin, session } from "@/lib/auth";
import { database } from "@/lib/db";
import { AdminForms } from "@/components/forms";
import { EmptyState, PageIntro } from "@/components/site";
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
  return <section className="frame inner-page">
    <PageIntro section="Administration" title="Evaluation workspace."><p>Publish challenge versions, configure rubrics, and review similarity flags.</p></PageIntro>
    <AdminForms rubrics={rubrics.rows} />
    <div className="section-head subhead"><h2>Similarity review</h2></div>
    {reviews.rows.length ? <div className="stack">{reviews.rows.map(review => <details className="panel review" key={review.id}>
      <summary>{review.slug} · @{review.login} · {Math.round(review.similarity * 100)}% similar</summary>
      <div className="field-grid columns"><div><h3>@{review.login}</h3><pre>{review.source}</pre></div><div><h3>@{review.other_login}</h3><pre>{review.other_source}</pre></div></div>
      <form action={reviewSubmission} className="actions"><input type="hidden" name="id" value={review.id} />
        <button className="button button-outline" name="resolution" value="dismissed">Dismiss flag</button>
        <button className="button button-outline" name="resolution" value="confirmed">Confirm similarity</button>
      </form>
    </details>)}</div> : <EmptyState title="No pending reviews"><p>Submissions with high similarity will appear here.</p></EmptyState>}
  </section>;
}
