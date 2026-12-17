import { ArrowRight, ArrowUpRight } from "lucide-react";
import { dimensions } from "@/lib/catalog";
import { catalog } from "@/lib/data";
import { ChallengeShowcase } from "@/components/challenge-showcase";
import { MotionLink } from "@/components/motion";
import { ScrollHero } from "@/components/scroll-hero";
import { LandingMotion } from "@/components/landing-motion";
import "./landing.css";
import "./scroll-hero.css";
import "./cinematic.css";
import "./challenge-showcase.css";

export default async function Home() {
  const challenges = (await catalog()).slice(0, 4);

  return <LandingMotion>
    <ScrollHero />

    <ChallengeShowcase tasks={challenges} />

    <section id="evaluation" className="landing-approach" aria-labelledby="evaluation-title">
      <div className="frame landing-approach-grid">
        <div className="landing-approach-copy">
          <p className="landing-kicker">The approach</p>
          <h2 id="evaluation-title">
            <span>Every score</span>{" "}
            <span className="landing-accent">has a trail.</span>
          </h2>
          <div className="landing-approach-text">
            <p>We record the submitted code, test outcomes, and rubric version behind each result.</p>
            <p>The rubric determines pass or fail. Optional AI feedback explains where you can improve.</p>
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
