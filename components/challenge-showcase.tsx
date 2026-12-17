import { ArrowDown, ArrowUpRight } from "lucide-react";
import type { Task } from "@/lib/catalog";
import { runtimeDetails } from "@/lib/runtimes";
import { MotionLink } from "@/components/motion";

const editions: Record<string, { artwork: string; split: number; theme: string }> = {
  "repair-a-rest-api": { artwork: "/art/showcase-routing.webp", split: 2, theme: "routing" },
  "reconcile-a-ledger": { artwork: "/art/showcase-ledger.webp", split: 1, theme: "ledger" },
  "build-a-rate-limiter": { artwork: "/art/showcase-aperture.webp", split: 2, theme: "aperture" },
  "batch-webhook-deliveries": { artwork: "/art/showcase-relay.webp", split: 2, theme: "relay" },
  "build-a-service-status-panel": { artwork: "/art/status-panel.webp", split: 2, theme: "relay" },
};

const number = (index: number) => String(index + 1).padStart(2, "0");

export function ChallengeShowcase({ tasks }: { tasks: Task[] }) {
  return <section className="showcase" id="challenges" aria-labelledby="challenge-title">
    <div className="showcase-stage" data-showcase-stage>
      <header className="showcase-masthead">
        <div>
          <p className="showcase-label"><span aria-hidden="true" />Open challenges</p>
          <h2 id="challenge-title">Work worth showing.</h2>
        </div>
        <MotionLink href="/tasks" className="showcase-catalog">All challenges <ArrowUpRight size={16} aria-hidden="true" /></MotionLink>
      </header>

      <div className="showcase-scenes">
        {tasks.map((task, index) => {
          const edition = editions[task.slug];
          const theme = edition?.theme ?? ["routing", "ledger", "aperture", "relay"][index % 4];
          const words = task.title.split(" ");
          const split = Math.min(words.length - 1, edition?.split ?? Math.ceil(words.length / 2));
          const lines = words.length > 1 ? [words.slice(0, split).join(" "), words.slice(split).join(" ")] : words;
          return <article key={task.slug} className="showcase-scene" data-scene={theme} aria-labelledby={"scene-title-" + index}>
            <div className="showcase-art" aria-hidden="true">
              <img src={edition?.artwork ?? "/art/graphite-field.webp"} alt="" decoding="async" loading={index === 0 ? "eager" : "lazy"} />
            </div>
            <div className="showcase-optic" aria-hidden="true"><i /><i /><i /></div>
            <div className="showcase-copy">
              <p className="showcase-category" data-scene-detail><span>{number(index)}</span>{task.skill}</p>
              <h3 id={"scene-title-" + index} aria-label={task.title}>
                {lines.map(line => <span className="showcase-line" key={line} aria-hidden="true"><span data-scene-line>{line}</span></span>)}
              </h3>
              <p className="showcase-summary" data-scene-detail>{task.summary}</p>
              <MotionLink href={"/tasks/" + task.slug} className="showcase-action" aria-label={"Open challenge: " + task.title}>
                Open challenge <span><ArrowUpRight size={19} aria-hidden="true" /></span>
              </MotionLink>
            </div>
            <dl className="showcase-metadata" data-scene-detail>
              <div><dt>Runtime</dt><dd>{runtimeDetails[task.runtime ?? "python"].label}</dd></div>
              <div><dt>Level</dt><dd>{task.difficulty}</dd></div>
              <div><dt>Time</dt><dd>{task.minutes} min</dd></div>
            </dl>
          </article>;
        })}
      </div>

      <footer className="showcase-console">
        <span className="showcase-scroll-cue" aria-hidden="true"><ArrowDown size={14} /> Scroll to explore</span>
        <nav aria-label="Featured challenges" className="showcase-index">
          {tasks.map((task, index) => <button type="button" key={task.slug} data-scene-step={index} aria-label={number(index) + " " + task.title}>
            <span>{number(index)}</span><i aria-hidden="true" />
          </button>)}
        </nav>
        <span className="showcase-count" aria-hidden="true"><b data-scene-count>01</b><span />{String(tasks.length).padStart(2, "0")}</span>
      </footer>
    </div>
  </section>;
}
