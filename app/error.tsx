"use client";

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section className="frame inner-page"><div className="panel empty-state">
    <h1>Something went wrong.</h1><p>Try loading the page again.</p>
    <button className="button button-primary" onClick={reset}>Try again</button>
  </div></section>;
}
