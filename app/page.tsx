import { ArrowRight, ArrowUpRight } from "lucide-react";
import { dimensions } from "@/lib/catalog";
import { catalog } from "@/lib/data";
import { TaskCard } from "@/components/site";
import { MotionLink } from "@/components/motion";
import { ScrollHero } from "@/components/scroll-hero";
import { LandingMotion } from "@/components/landing-motion";
import "./landing.css";
import "./scroll-hero.css";
import "./cinematic.css";

export default async function Home() {
  const challenges = (await catalog()).slice(0, 4);
  const cardNumber = (index: number) => String(index + 1).padStart(2, "0");

  return <LandingMotion>
    <ScrollHero />

    <section className="landing-challenges" id="challenges" aria-labelledby="challenge-title">
      <div className="landing-stage" data-card-stage>
        <div className="frame landing-stage-inner">
          <div className="landing-stage-head">
            <div>
              <p className="landing-kicker">Open challenges</p>
              <h2 id="challenge-title">Work worth showing.</h2>
            </div>
            <MotionLink className="text-link" href="/tasks">View all challenges <ArrowUpRight size={17} aria-hidden="true" /></MotionLink>
          </div>
          <div className="landing-deck-controls" role="group" aria-label="Choose a featured challenge">
            {challenges.map((task, index) => <button
              type="button" key={task.slug} data-card-step={index} aria-label={`${cardNumber(index)} ${task.title}`}
            ><span>{cardNumber(index)}</span>{" "}<strong>{task.title}</strong><ArrowUpRight size={16} aria-hidden="true" /></button>)}
          </div>
          <ol className="landing-deck" role="list">
            {challenges.map((task, index) => <li data-featured-card key={task.slug}>
              <span className="landing-card-number" aria-hidden="true">{cardNumber(index)}</span>
              <TaskCard task={task} featured />
            </li>)}
          </ol>
        </div>
      </div>
    </section>

    <section id="evaluation" className="landing-approach" aria-labelledby="evaluation-title">
      <div className="frame landing-approach-grid">
        <div className="landing-approach-copy">
          <p className="landing-kicker">The approach</p>
          <h2 id="evaluation-title">
            <span data-approach-line>Every score</span>{" "}
            <span className="landing-accent" data-approach-line>has a trail.</span>
          </h2>
          <div className="landing-approach-text">
            <p data-approach-line>We record the submitted code, test outcomes, and rubric version behind each result.</p>
            <p data-approach-line>The rubric determines pass or fail. Optional AI feedback explains where you can improve.</p>
          </div>
        </div>
        <dl className="landing-rubric" aria-label="Scoring weights">
          {dimensions.map(dimension => <div key={dimension.key} className="landing-rubric-row">
            <dt>{dimension.title}</dt>
            <dd className="landing-rubric-weight">{dimension.weight}<small>%</small></dd>
            <dd className="landing-rubric-detail">{dimension.detail}</dd>
            <dd className="landing-rubric-meter" aria-hidden="true"><span style={{ width: `${dimension.weight}%` }} /></dd>
          </div>)}
        </dl>
      </div>
    </section>

    <section className="landing-cta" aria-labelledby="closing-title">
      <div className="frame landing-cta-body">
        <div>
          <p className="landing-kicker">Get started</p>
          <h2 id="closing-title">Let your work speak<span className="landing-accent">.</span></h2>
        </div>
        <div className="landing-cta-action">
          <p className="landing-cta-copy">Take on a challenge and build a record of your skills, or find candidates whose work you can verify.</p>
          <div className="landing-cta-links">
            <MotionLink className="button button-primary" href="/tasks">Explore challenges <ArrowRight size={17} aria-hidden="true" /></MotionLink>
            <MotionLink className="button button-outline" href="/employers">Search candidates <ArrowUpRight size={16} aria-hidden="true" /></MotionLink>
          </div>
        </div>
      </div>
    </section>
  </LandingMotion>;
}
