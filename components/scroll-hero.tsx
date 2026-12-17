import Image from "next/image";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { MotionLink } from "./motion";

export function ScrollHero() {
  return <section className="scroll-hero relative isolate overflow-clip" aria-labelledby="landing-title">
    <div className="hero-scenery" aria-hidden="true">
      <Image src="/art/graphite-field.webp" alt="" fill unoptimized fetchPriority="high" />
    </div>
    <div className="frame scroll-hero-inner relative grid">
      <div className="scroll-hero-copy relative z-1 min-w-0">
        <p className="scroll-hero-label flex items-center gap-3"><span aria-hidden="true" />Skills verified by code</p>
        <h1 id="landing-title" className="scroll-hero-title">
          <span className="hero-line"><span>Show the work.</span></span>{" "}
          <span className="hero-line scroll-hero-accent"><span>Earn the proof.</span></span>
        </h1>
        <p className="scroll-hero-lead">Solve practical engineering challenges and build a verified skill profile backed by the code you write and the tests you pass.</p>
        <div className="scroll-hero-actions flex flex-wrap items-center gap-3">
          <MotionLink className="button button-primary" href="/tasks">Explore challenges <ArrowRight size={17} aria-hidden="true" /></MotionLink>
          <MotionLink className="button button-outline" href="/employers">Find talent <ArrowUpRight size={16} aria-hidden="true" /></MotionLink>
        </div>
      </div>

      <div className="scroll-hero-art pointer-events-none" aria-hidden="true">
        <Image className="scroll-hero-logo" src="/art/mark.webp" alt="" fill unoptimized preload />
      </div>

      <div className="scroll-hero-footer relative z-1 flex items-center">
        <a href="#challenges" className="scroll-hero-cue inline-flex items-center gap-3">
          <span className="scroll-hero-cue-icon grid place-items-center" aria-hidden="true"><ArrowDown size={15} /></span>
          Scroll
        </a>
      </div>
    </div>
  </section>;
}
