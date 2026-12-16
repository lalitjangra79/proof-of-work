import Link from "next/link";
import { PageIntro } from "@/components/site";

export default function NotFound() {
  return <section className="frame inner-page">
    <PageIntro section="404" title="Page unavailable"><p>This page may have moved or may require access.</p></PageIntro>
    <Link className="button button-primary" href="/tasks">Browse challenges</Link>
  </section>;
}
