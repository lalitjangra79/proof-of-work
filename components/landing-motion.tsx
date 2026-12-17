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
    .to(select(".hero-scenery"), { yPercent: 12, scale: 1.14, duration: 1 }, 0)
    .to(select(".scroll-hero-footer"), { y: -12, opacity: 0, duration: 0.48 }, 0.08);
}

function animateCards(page: HTMLElement, lenis: Lenis, pinStart: () => string, canPin: boolean) {
  const stage = page.querySelector<HTMLElement>("[data-card-stage]");
  if (!stage) return;
  const cards = [...stage.querySelectorAll<HTMLElement>("[data-featured-card]")];
  if (!canPin || cards.length < 2) {
    for (const card of cards) {
      const image = card.querySelector(".card-art img");
      if (image) gsap.from(image, { scale: 1.14, ease: "none", scrollTrigger: { trigger: card, start: "top 96%", end: "top 58%", scrub: true } });
    }
    return;
  }

  stage.dataset.deckMode = "stack";
  const buttons = [...stage.querySelectorAll<HTMLButtonElement>("[data-card-step]")];
  const shut = "inset(0 100% 0 0)";
  const open = "inset(0 0% 0 0)";
  gsap.set(cards.slice(1), { visibility: "hidden", clipPath: shut });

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
  timeline.addLabel("card-0", 0.56);

  cards.slice(1).forEach((card, offset) => {
    const index = offset + 1;
    timeline.set(card, { visibility: "visible" }, index - 0.17)
      .to(card, { clipPath: open, duration: 0.34 }, index - 0.17)
      .set(cards[index - 1], { visibility: "hidden" }, index + 0.17)
      .addLabel(`card-${index}`, index + 0.54);
  });
  // Leave time to read the final card before the section releases.
  timeline.to({}, { duration: 0.55 });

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
    const hash = location.hash;
    const section = hash === "#challenges" || hash === "#evaluation" ? page.querySelector<HTMLElement>(hash) : null;
    gsap.registerPlugin(ScrollTrigger, SplitText);

    const media = gsap.matchMedia();
    media.add({
      motion: "(prefers-reduced-motion: no-preference)",
      tall: "(min-height: 650px)",
      mobileParticles: "(max-width: 760px)",
      tabletParticles: "(min-width: 761px) and (max-width: 1039px)",
    }, context => {
      if (!context.conditions?.motion) return;
      const lenis = new Lenis({ lerp: 0.12, stopInertiaOnNavigate: true });
      const frame = (seconds: number) => lenis.raf(seconds * 1000);
      gsap.ticker.add(frame);
      const unsubscribe = lenis.on("scroll", ScrollTrigger.update);
      const logo = page.querySelector<HTMLImageElement>(".scroll-hero-logo");
      const particleCount = context.conditions.mobileParticles ? 3600 : context.conditions.tabletParticles ? 6200 : 9600;
      let disposed = false;
      let teardownParticles: (() => void) | undefined;
      if (logo) {
        void Promise.all([logo.decode(), import("./logo-particles")]).then(([, particles]) => {
          if (!disposed) teardownParticles = particles.mountLogoParticles(page, logo, particleCount, pinStart);
        }).catch(() => { /* The hero's original logo also serves as the WebGL fallback. */ });
      }

      animateHero(page, pinStart);
      const teardownCards = animateCards(page, lenis, pinStart, context.conditions.tall);
      const approach = page.querySelector<HTMLElement>(".landing-approach-copy");
      const approachSplit = approach && SplitText.create(approach.querySelectorAll("[data-approach-line]"), {
        type: "lines",
        tag: "span",
        linesClass: "landing-approach-line",
        mask: "lines",
        autoSplit: true,
        aria: "none",
        onSplit: split => gsap.from(split.lines, {
          yPercent: 103, stagger: 0.12, ease: "none",
          scrollTrigger: { trigger: approach, start: "top 89%", end: "center 47%", scrub: true },
        }),
      });
      const meters = page.querySelectorAll(".landing-rubric-meter > span");
      gsap.from(meters, { scaleX: 0, stagger: 0.1, ease: "none",
        scrollTrigger: { trigger: ".landing-rubric", start: "top 90%", end: "center 48%", scrub: true } });
      const cta = page.querySelector<HTMLElement>(".landing-cta-body");
      if (cta) {
        gsap.from(cta.children, {
          y: 28, clipPath: "inset(0 0 100% 0)", stagger: 0.15, ease: "none",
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

    // Resolve incoming section links after the scroll layout has added pin spacing.
    const anchorFrame = section && requestAnimationFrame(() => {
      if (location.hash === hash) section.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => {
      if (anchorFrame) cancelAnimationFrame(anchorFrame);
      media.revert();
    };
  }, []);

  return <div className="proof-theme landing-page scroll-landing" data-landing-page ref={root}>{children}</div>;
}
