"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import CustomEase from "gsap/CustomEase";
import ScrollTrigger from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { mountChallengeShowcase } from "./challenge-showcase-motion";

function revealSections(page: HTMLElement) {
  const ease = CustomEase.create("", "0.22,1,0.36,1");
  const reveal = (trigger: Element | null, targets: Element[], delay = 0) => {
    if (!trigger || !targets.length) return;
    gsap.fromTo(targets, { y: 14, opacity: 0.75 }, {
      y: 0,
      opacity: 1,
      duration: 0.6,
      delay,
      stagger: 0.05,
      ease,
      clearProps: "transform,opacity",
      scrollTrigger: { trigger, start: "top 92%", once: true },
    });
  };
  const approach = page.querySelector(".landing-approach-copy");
  reveal(approach, [...page.querySelectorAll(".landing-approach-copy > .landing-kicker, .landing-approach-copy > h2, .landing-approach-text > p")]);
  reveal(page.querySelector(".landing-rubric"), [...page.querySelectorAll(".landing-rubric-row")]);
  const cta = page.querySelector(".landing-cta-body");
  if (cta) reveal(cta, [...cta.children]);
  const footer = document.querySelector(".footer-inner");
  if (footer) reveal(footer, [...footer.children]);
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
    gsap.registerPlugin(ScrollTrigger, CustomEase);

    const media = gsap.matchMedia();
    media.add({
      motion: "(prefers-reduced-motion: no-preference)",
      tall: "(min-height: 610px)",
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

      const teardownShowcase = context.conditions.tall && mountChallengeShowcase(page, lenis, pinStart);
      revealSections(page);

      // Establish the pin spacing before measuring the sections below it.
      ScrollTrigger.refresh();
      return () => {
        disposed = true;
        teardownParticles?.();
        if (teardownShowcase) teardownShowcase();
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
