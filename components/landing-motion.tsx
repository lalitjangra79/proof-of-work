"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import SplitText from "gsap/SplitText";
import Lenis from "lenis";

function animateHero(page: HTMLElement, pinStart: () => string) {
  const hero = page.querySelector<HTMLElement>(".scroll-hero");
  if (!hero) return;
  const select = gsap.utils.selector(hero);
  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: hero, start: pinStart, end: "bottom 24%", scrub: true },
  })
    .to(select(".scroll-hero-copy"), { y: -104, opacity: 0, duration: 1 }, 0)
    .to(select(".scroll-hero-footer"), { y: -12, opacity: 0, duration: 0.48 }, 0.08);
}

function animateCards(page: HTMLElement, lenis: Lenis, pinStart: () => string, compact: boolean, canPin: boolean) {
  const stage = page.querySelector<HTMLElement>("[data-card-stage]");
  if (!stage) return;
  const cards = [...stage.querySelectorAll<HTMLElement>("[data-featured-card]")];
  if (!canPin || cards.length < 2) {
    for (const card of cards) {
      gsap.from(card, { y: 24, opacity: 0.76, ease: "none", scrollTrigger: { trigger: card, start: "top 96%", end: "top 64%", scrub: true } });
    }
    return;
  }

  stage.dataset.deckMode = compact ? "stack" : "row";
  const buttons = [...stage.querySelectorAll<HTMLButtonElement>("[data-card-step]")];
  gsap.set(cards.slice(1), { autoAlpha: 0, x: compact ? 30 : 40 });

  const timeline = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: stage,
      start: pinStart,
      end: () => `+=${cards.length * Math.round(Math.min(innerHeight * 0.28, 235))}`,
      pin: true,
      anticipatePin: 1,
      scrub: true,
    },
  });
  timeline.from(cards[0], { opacity: 0.84, y: 16, duration: 0.46 }, 0).addLabel("card-0", 0.56);

  cards.slice(1).forEach((card, offset) => {
    const index = offset + 1;
    if (compact) timeline.to(cards[index - 1], { x: -32, autoAlpha: 0, duration: 0.34 }, index - 0.22);
    timeline.to(card, { x: 0, autoAlpha: 1, duration: 0.46 }, index - 0.05).addLabel(`card-${index}`, index + 0.54);
  });
  // Leave time to read the final card before the section releases.
  timeline.to({}, { duration: 0.55 });

  if (!compact) return () => { delete stage.dataset.deckMode; };

  let activeIndex = -1;
  function updateActive() {
    const nextIndex = Math.min(cards.length - 1, Math.floor(timeline.time()));
    if (activeIndex === nextIndex) return;
    activeIndex = nextIndex;
    cards.forEach((card, index) => { card.inert = index !== nextIndex; });
    buttons.forEach((button, index) => {
      if (index === nextIndex) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
  }
  timeline.eventCallback("onUpdate", updateActive);
  updateActive();

  const jumpToCard = (event: MouseEvent) => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>("[data-card-step]");
    const trigger = timeline.scrollTrigger;
    if (!button || !trigger) return;
    lenis.scrollTo(trigger.labelToScroll(`card-${button.dataset.cardStep}`), { duration: 0.55 });
  };
  stage.addEventListener("click", jumpToCard);

  return () => {
    stage.removeEventListener("click", jumpToCard);
    cards.forEach(card => { card.inert = false; });
    buttons.forEach(button => button.removeAttribute("aria-current"));
    delete stage.dataset.deckMode;
  };
}

export function LandingMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = root.current;
    if (!page) return;
    const header = document.querySelector<HTMLElement>(".site-header");
    const pinStart = () => `top top+=${header?.offsetHeight ?? 0}`;
    gsap.registerPlugin(ScrollTrigger, SplitText);

    const media = gsap.matchMedia();
    media.add({
      motion: "(prefers-reduced-motion: no-preference)",
      compact: "(max-width: 1039px)",
      tall: "(min-height: 650px)",
      mobileParticles: "(max-width: 760px)",
    }, context => {
      if (!context.conditions?.motion) return;
      const lenis = new Lenis({ lerp: 0.12, stopInertiaOnNavigate: true });
      const frame = (seconds: number) => lenis.raf(seconds * 1000);
      gsap.ticker.add(frame);
      const unsubscribe = lenis.on("scroll", ScrollTrigger.update);
      const logo = page.querySelector<HTMLImageElement>(".scroll-hero-logo");
      const particleCount = context.conditions.mobileParticles ? 2500 : 6000;
      let disposed = false;
      let teardownParticles: (() => void) | undefined;
      if (logo) {
        void Promise.all([logo.decode(), import("./logo-particles")]).then(([, particles]) => {
          if (!disposed) teardownParticles = particles.mountLogoParticles(page, logo, particleCount, pinStart);
        }).catch(() => { /* The hero's original logo also serves as the WebGL fallback. */ });
      }

      animateHero(page, pinStart);
      const teardownCards = animateCards(page, lenis, pinStart, context.conditions.compact, context.conditions.tall);
      const approach = page.querySelector<HTMLElement>(".landing-approach-copy");
      const approachSplit = approach && SplitText.create(approach.querySelectorAll("[data-approach-line]"), {
        type: "lines",
        tag: "span",
        linesClass: "landing-approach-line",
        autoSplit: true,
        aria: "none",
        onSplit: split => gsap.from(split.lines, {
          y: 28, opacity: 0.61, stagger: 0.22, ease: "none",
          scrollTrigger: { trigger: approach, start: "top 89%", end: "center 47%", scrub: true },
        }),
      });
      const cta = page.querySelector<HTMLElement>(".landing-cta-body");
      if (cta) {
        gsap.from(cta, {
          y: 24, opacity: 0.76, ease: "none",
          scrollTrigger: { trigger: cta, start: "top 96%", end: "top 62%", scrub: true },
        });
      }

      // Establish the pin spacing before measuring the sections below it.
      ScrollTrigger.refresh();
      return () => {
        disposed = true;
        teardownParticles?.();
        approachSplit?.revert();
        teardownCards?.();
        unsubscribe();
        gsap.ticker.remove(frame);
        lenis.destroy();
      };
    }, page);

    return () => media.revert();
  }, []);

  return <div className="proof-theme landing-page scroll-landing" data-landing-page ref={root}>{children}</div>;
}
