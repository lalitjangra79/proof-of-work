import Image from "next/image";
import { ArrowDown, ArrowRight, ArrowUpRight, Box, Check, CircleCheck, FileCode2, Fingerprint, ShieldCheck } from "lucide-react";
import { dimensions } from "@/lib/catalog";
import { catalog } from "@/lib/data";
import { TaskCard } from "@/components/site";
import { MotionLink, ProofField, Reveal } from "@/components/motion";
import "./landing.css";

function EvaluationPreview() {
  return <figure className="evaluation-preview">
    <figcaption className="preview-header">
      <span><FileCode2 size={16} aria-hidden="true" /> Example evaluation</span>
      <span className="preview-language">Python</span>
    </figcaption>
    <div className="preview-body">
      <div className="preview-input">
        <p className="preview-label">Submission</p>
        <p className="preview-title">Repair a REST API</p>
        <ul>
          <li><Check size={15} aria-hidden="true" /> Source pinned</li>
          <li><Check size={15} aria-hidden="true" /> Sandbox isolated</li>
          <li><Check size={15} aria-hidden="true" /> Checks complete</li>
        </ul>
      </div>
      <div className="preview-output">
        <p className="preview-verdict"><CircleCheck size={14} aria-hidden="true" /> Passed</p>
        <p className="preview-score">96<span> / 100</span></p>
        <p className="preview-tests"><span>Public + hidden tests</span><strong>18 / 18</strong></p>
      </div>
    </div>
  </figure>;
}

export default async function Home() {
  const challenges = (await catalog()).slice(0, 3);

  return <div className="proof-theme landing-page" data-landing-page>
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="frame landing-hero-inner">
        <div className="landing-intro">
          <p className="landing-kicker landing-enter"><span aria-hidden="true" /> Skills verified by code</p>
          <h1 id="landing-title" aria-label="Show the work. Earn the proof.">
            <span className="headline-mask"><span>Show the work.</span></span>
            <span className="headline-mask headline-accent"><span>Earn the proof.</span></span>
          </h1>
          <p className="landing-lead landing-enter">Solve practical engineering challenges and build a verified skill profile backed by the code you write and the tests you pass.</p>
          <div className="landing-actions landing-enter">
            <MotionLink className="button button-primary" href="/tasks">Explore challenges <ArrowRight size={17} aria-hidden="true" /></MotionLink>
            <MotionLink className="button button-outline" href="/employers">Find talent <ArrowUpRight size={16} aria-hidden="true" /></MotionLink>
          </div>
        </div>
        <div className="landing-visual" aria-hidden="true">
          <ProofField>
            <div className="proof-orbit" />
            <div className="proof-prism">
              <Image src="/art/verification-prism.webp" alt="" fill sizes="(max-width: 720px) 92vw, 52vw" preload />
            </div>
            <div className="proof-glint" />
          </ProofField>
        </div>
        <div className="landing-proof-strip landing-enter">
          <span><Box size={16} aria-hidden="true" /> Docker-isolated runs</span>
          <span><ShieldCheck size={17} aria-hidden="true" /> Versioned scoring</span>
          <span><Fingerprint size={17} aria-hidden="true" /> Verifiable evidence</span>
          <a href="#challenges" className="landing-down">See the challenges <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </section>

    <section className="frame landing-section landing-challenges" id="challenges" aria-labelledby="challenge-title">
      <Reveal className="landing-section-head">
        <div>
          <p className="landing-kicker">Open challenges</p>
          <h2 id="challenge-title">Work worth showing.</h2>
        </div>
        <MotionLink className="text-link" href="/tasks">View all challenges <ArrowUpRight size={17} aria-hidden="true" /></MotionLink>
      </Reveal>
      <Reveal className="task-grid" stagger>
        {challenges.map(task => <TaskCard task={task} key={task.slug} />)}
      </Reveal>
    </section>

    <section id="evaluation" className="landing-evaluation" aria-labelledby="evaluation-title">
      <div className="frame landing-section landing-rubric-grid">
        <Reveal>
          <div>
            <p className="landing-kicker">How scoring works</p>
            <h2 id="evaluation-title">Every score has a trail.</h2>
            <p className="landing-section-copy">The evaluation records the source, test outcomes, and rubric version behind each result. The rubric determines pass or fail. Optional AI feedback can explain weaknesses.</p>
          </div>
          <EvaluationPreview />
        </Reveal>
        <Reveal className="landing-rubric-list" stagger>
          {dimensions.map(dimension => <div className="landing-rubric-row" key={dimension.key}>
            <strong>{dimension.weight}<span>%</span></strong>
            <div><h3>{dimension.title}</h3><p>{dimension.detail}</p></div>
          </div>)}
        </Reveal>
      </div>
    </section>

    <section className="frame landing-section landing-employers" aria-labelledby="employer-title">
      <Reveal className="landing-employer-panel">
        <div>
          <p className="landing-kicker">For employers</p>
          <h2 id="employer-title">Find people who can do the work.</h2>
          <p className="landing-section-copy">Search by demonstrated skill and see the evaluation evidence behind each public profile.</p>
        </div>
        <MotionLink className="button button-primary" href="/employers">Search candidates <ArrowUpRight size={16} aria-hidden="true" /></MotionLink>
      </Reveal>
    </section>
  </div>;
}
