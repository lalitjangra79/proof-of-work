import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import type Lenis from "lenis";
import type { createShowcaseCanvas, SceneFrame } from "./challenge-showcase-canvas";
import { observeShowcaseGestures, type ScrollDirection } from "./challenge-showcase-gestures";

const CHAPTER_SPACING = 44;
const TRANSITION_SECONDS = .62;
const EDIT = .52;
const limit = gsap.utils.clamp(0, 1);
const ease = gsap.parseEase("power2.inOut");

function readScene(node: HTMLElement) {
  return {
    node,
    art: node.querySelector<HTMLElement>(".showcase-art")!,
    image: node.querySelector<HTMLImageElement>(".showcase-art img")!,
    optic: node.querySelector<HTMLElement>(".showcase-optic")!,
    action: node.querySelector<HTMLElement>(".showcase-action")!,
    lines: [...node.querySelectorAll<HTMLElement>("[data-scene-line]")],
    details: [...node.querySelectorAll<HTMLElement>("[data-scene-detail]")],
  };
}

type Scene = ReturnType<typeof readScene>;

function aperture(mode: number, amount: number) {
  if (amount >= 1) return "none";
  const edge = amount * 146 - 20;
  if (mode === 1) return "circle(" + (amount * 95) + "% at 58% 43%)";
  if (mode === 2) {
    const lift = 120 - amount * 145;
    return "polygon(0 " + (lift + 14) + "%, 25% " + (lift - 8) + "%, 70% " + (lift + 9) + "%, 100% " + (lift - 19) + "%, 100% 100%, 0 100%)";
  }
  return "polygon(0 0, " + edge + "% 0, " + (edge - 16) + "% 52%, " + (edge + 24) + "% 100%, 0 100%)";
}

function animateCopy(scene: Scene, index: number, progress: number, entering: boolean) {
  const direction = entering ? 1 : -1;
  scene.lines.forEach((line, row) => {
    const remaining = 1 - ease(limit((progress - row * .13) / .79));
    const distance = remaining * direction;
    switch (index % 4) {
      case 1:
        line.style.transform = "translate3d(0," + (-distance * 130) + "%,0) skewY(" + (distance * 5) + "deg)";
        break;
      case 2:
        line.style.transform = "perspective(650px) translate3d(0," + (distance * 42) + "%," + (-remaining * 85) + "px) rotateX(" + (distance * 24) + "deg)";
        line.style.clipPath = "inset(" + (remaining * 55) + "% 0)";
        break;
      case 3:
        line.style.transform = "translate3d(" + (distance * 13) + "%," + (distance * 125) + "%,0) skewX(" + (distance * 9) + "deg)";
        break;
      default:
        line.style.transform = "translate3d(" + (-distance * 14) + "%," + (distance * 126) + "%,0) rotate(" + (distance * 4) + "deg)";
    }
  });
  [...scene.details, scene.action].forEach((piece, row) => {
    const amount = ease(limit((progress - row * .055) / .79));
    const side = (1 - amount) * 100;
    piece.style.clipPath = entering ? "inset(" + side + "% 0 0)" : "inset(0 0 " + side + "%)";
    piece.style.transform = "translate3d(0," + ((1 - amount) * direction * 12) + "px,0)";
  });
}

export function mountChallengeShowcase(page: HTMLElement, lenis: Lenis, pinStart: () => string) {
  const stage = page.querySelector<HTMLElement>("[data-showcase-stage]");
  if (!stage) return;
  const scenes = [...stage.querySelectorAll<HTMLElement>("[data-scene]")].map(readScene);
  const controls = [...stage.querySelectorAll<HTMLButtonElement>("[data-scene-step]")];
  const meter = stage.querySelector<HTMLElement>("[data-scene-count]");
  if (scenes.length < 2 || scenes.length !== controls.length || !meter) return;

  const lastChapter = scenes.length - 1;
  const cursor = { time: 0 };
  const prelude = { amount: 1 };
  let canvas: Awaited<ReturnType<typeof createShowcaseCanvas>>;
  let lastActive = -1;
  let lastRange = "";
  let previous: SceneFrame | undefined;
  let disposed = false;
  let chapter = 0;
  let leg = 0;
  let transition: gsap.core.Tween | undefined;
  let exitAfterTransition: ScrollDirection | undefined;
  stage.setAttribute("data-showcase-motion", "");

  const render = () => {
    if (disposed) return;
    const time = cursor.time;
    const enteringSection = time === 0 ? 1 - prelude.amount : 0;
    const next = Math.max(1, Math.ceil(time));
    const raw = limit(time - next + 1);
    const mix = ease(raw);
    const from = raw === 1 ? next : next - 1;
    const to = raw === 0 ? next - 1 : next;
    const active = raw < EDIT ? from : to;
    const state = from + ":" + to;

    if (state !== lastRange) {
      lastRange = state;
      scenes.forEach(({ node, art }, i) => {
        node.toggleAttribute("data-scene-visible", i === from || i === to);
        art.toggleAttribute("data-scene-front", i === to && from !== to);
        // Clear a former foreground mask before showing it as a backdrop again.
        if (i === from || i !== to) art.style.clipPath = "";
      });
    }
    if (active !== lastActive) {
      lastActive = active;
      const restoreFocus = scenes.some(({ node }, index) => index !== active && node.contains(document.activeElement));
      if (restoreFocus) controls[active].focus({ preventScroll: true });
      scenes.forEach(({ node }, index) => {
        node.inert = index !== active;
        node.toggleAttribute("data-scene-live", index === active);
      });
      controls.forEach((button, index) => {
        if (index === active) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      meter.textContent = String(active + 1).padStart(2, "0");
    }

    if (from !== to) scenes[to].art.style.clipPath = aperture((to - 1) % 3, mix);
    for (const index of new Set([from, to])) {
      const scene = scenes[index];
      const drift = time - index + .36 - enteringSection * .8;
      const depth = Math.sin(raw * Math.PI);
      scene.node.style.setProperty("--scene-shade", String(from === to ? 1 : index === from ? 1 - mix : mix));
      scene.image.style.transform = "translate3d(" + (drift * -2.5) + "%," + (drift * 1.4) + "%,0) scale(" + (1.055 + depth * .045) + ")";
      scene.optic.style.transform = "translate3d(" + (drift * 27) + "px," + (drift * -18) + "px,0) scale(" + (1 - drift * .09) + ")";
      scene.optic.style.opacity = String((from === to ? 1 : index === from ? 1 - mix : mix) * .58);
    }
    const entering = active === to;
    const copy = from === to ? 1 - enteringSection : entering ? limit((raw - EDIT) / .39) : limit((EDIT - raw) / .36);
    animateCopy(scenes[active], active, copy, entering);
    controls.forEach((button, index) => {
      button.style.setProperty("--index-fill", limit(time - index + .98) * 100 + "%");
    });

    previous = { from, to, mix: from === to ? 0 : mix, time: time + .36 - enteringSection * .8 };
    canvas?.draw(previous);
  };

  gsap.fromTo(prelude, { amount: 0 }, {
    amount: 1,
    ease: "none",
    onUpdate: render,
    scrollTrigger: { trigger: stage, start: "top 96%", end: pinStart, scrub: true },
  });
  const animate = (direct = false) => {
    const distance = chapter - cursor.time;
    if (!distance) {
      if (exitAfterTransition) {
        const direction = exitAfterTransition;
        exitAfterTransition = undefined;
        lenis.scrollTo((direction > 0 ? trigger.end : trigger.start) + direction * 70, { duration: .28 });
      }
      return;
    }
    leg = direct ? chapter : distance > 0 ? Math.floor(cursor.time) + 1 : Math.ceil(cursor.time) - 1;
    transition = gsap.to(cursor, {
      time: leg,
      duration: TRANSITION_SECONDS * Math.min(1, Math.abs(leg - cursor.time)),
      ease: "none",
      onUpdate: render,
      onComplete: () => {
        transition = undefined;
        animate();
      },
    });
  };

  const select = (index: number, direct = false) => {
    if (index === chapter) return;
    chapter = index;
    exitAfterTransition = undefined;
    if (transition && (direct || Math.sign(chapter - cursor.time) !== Math.sign(leg - cursor.time))) {
      transition.kill();
      transition = undefined;
    }
    if (!transition) animate(direct);
  };

  const trigger = ScrollTrigger.create({
    trigger: stage,
    start: pinStart,
    end: "+=" + (scenes.length * CHAPTER_SPACING),
    pin: true,
    anticipatePin: 1,
    onUpdate: self => select(Math.min(lastChapter, Math.floor(self.progress * scenes.length))),
    onToggle: self => stage.toggleAttribute("data-showcase-pinned", self.isActive),
  });
  render();

  const pan = (position: number) => lenis.scrollTo(position, { immediate: true, force: true });
  const goTo = (index: number, direct = false) => {
    select(index, direct);
    pan(trigger.start + (trigger.end - trigger.start) * (index + .5) / scenes.length);
  };
  const removeGestures = observeShowcaseGestures(stage, {
    bounds: () => ({ start: trigger.start, end: trigger.end }),
    wheelDestination: delta => lenis.targetScroll + delta,
    enter: direction => goTo(direction > 0 ? 0 : lastChapter),
    advance(direction) {
      const next = chapter + direction;
      if (next >= 0 && next <= lastChapter) {
        goTo(next);
        return true;
      }
      if (!transition) return false;
      exitAfterTransition = direction;
      return true;
    },
    release: (direction, distance) => pan((direction > 0 ? trigger.end : trigger.start) + direction * (2 + distance)),
    pan,
  });

  const onClick = (event: MouseEvent) => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>("[data-scene-step]");
    if (!button) return;
    goTo(Number(button.dataset.sceneStep), true);
  };
  stage.addEventListener("click", onClick);

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    void import("./challenge-showcase-canvas").then(async ({ createShowcaseCanvas: create }) => {
      if (disposed) return;
      const instance = await create(stage, scenes.map(scene => scene.image));
      if (disposed) instance?.dispose();
      else {
        canvas = instance;
        if (previous) canvas?.draw(previous);
      }
    }).catch(() => { /* The same timeline can render the image layers without WebGL. */ });
  }, { rootMargin: "360px" });
  observer.observe(stage);

  return () => {
    disposed = true;
    removeGestures();
    transition?.kill();
    observer.disconnect();
    canvas?.dispose();
    stage.removeEventListener("click", onClick);
    stage.removeAttribute("data-showcase-motion");
    stage.removeAttribute("data-showcase-pinned");
    controls.forEach(button => {
      button.style.removeProperty("--index-fill");
      button.removeAttribute("aria-current");
    });
    scenes.forEach(({ node, art, image, optic, details, lines, action }) => {
      node.inert = false;
      node.removeAttribute("data-scene-visible");
      node.removeAttribute("data-scene-live");
      art.removeAttribute("data-scene-front");
      for (const element of [node, art, image, optic, ...details, ...lines, action]) element.removeAttribute("style");
    });
  };
}
