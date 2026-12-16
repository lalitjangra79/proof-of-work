"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";

const reducedMotion = "(prefers-reduced-motion: reduce)";
let cancelDeparture: (() => void) | undefined;

function timeInMilliseconds(styles: CSSStyleDeclaration, property: string) {
  const time = styles.getPropertyValue(property).trim();
  const value = parseFloat(time);
  // Production CSS may serialize a millisecond token as fractional seconds.
  return time.endsWith("ms") ? value : value * 1000;
}

type MotionLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string };

export function MotionLink({ href, replace, scroll, ...props }: MotionLinkProps) {
  const router = useRouter();

  return <Link {...props} href={href} replace={replace} scroll={scroll} onNavigate={event => {
    if (!href.startsWith("/") || href.startsWith("//") || matchMedia(reducedMotion).matches) return;
    const currentPath = location.pathname;
    if (new URL(href, location.origin).pathname === currentPath) return;

    const page = document.querySelector<HTMLElement>("main#content");
    if (!page?.animate) return;
    const styles = getComputedStyle(page);
    const duration = timeInMilliseconds(styles, "--motion-route-out");
    const resetAfter = timeInMilliseconds(styles, "--motion-route-reset");
    if (!Number.isFinite(duration) || !Number.isFinite(resetAfter)) return;
    event.preventDefault();
    cancelDeparture?.();
    const animation = page.animate([
      { opacity: 1, transform: "none" },
      { opacity: .46, transform: "translate3d(0, -8px, 0)" },
    ], { duration, easing: styles.getPropertyValue("--motion-exit").trim(), fill: "forwards" });
    let timer = 0;
    let cancelled = false;
    let navigated = false;
    const cancel = () => {
      cancelled = true;
      clearTimeout(timer);
      animation.cancel();
      if (cancelDeparture === cancel) cancelDeparture = undefined;
    };
    cancelDeparture = cancel;
    const navigate = () => {
      if (navigated || cancelled) return;
      navigated = true;
      clearTimeout(timer);
      if (!page.isConnected || location.pathname !== currentPath) { cancel(); return; }
      if (replace) router.replace(href, { scroll });
      else router.push(href, { scroll });
      timer = window.setTimeout(cancel, resetAfter);
    };
    timer = window.setTimeout(navigate, duration + 50);
    void animation.finished.then(navigate, () => {});
  }} />;
}

export function SiteMotion() {
  const pathname = usePathname();
  const previousPath = useRef(pathname);

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    cancelDeparture?.();
    const page = document.querySelector<HTMLElement>("main#content");
    if (!page?.animate || matchMedia(reducedMotion).matches) return;
    const styles = getComputedStyle(page);
    const duration = timeInMilliseconds(styles, "--motion-route-in");
    if (!Number.isFinite(duration)) return;
    const animation = page.animate([
      { opacity: .46, transform: "translate3d(0, 9px, 0)" },
      { opacity: 1, transform: "none" },
    ], {
      duration,
      easing: styles.getPropertyValue("--motion-settle").trim(),
    });
    return () => animation.cancel();
  }, [pathname]);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    let scrolled: boolean | undefined;
    const update = () => {
      const next = scrollY >= 48;
      if (next === scrolled) return;
      scrolled = next;
      header.dataset.proofScrolled = String(next);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      delete header.dataset.proofScrolled;
    };
  }, []);
  return null;
}

export function Reveal({ children, className = "", stagger = false }: { children: ReactNode; className?: string; stagger?: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = element.current;
    if (!node || matchMedia(reducedMotion).matches || !("IntersectionObserver" in window)) return;
    const targets = stagger ? Array.from(node.children) : [node];
    const pending = targets.filter((target): target is HTMLElement =>
      target instanceof HTMLElement && target.getBoundingClientRect().top > innerHeight);
    if (!pending.length) return;

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
        entry.target.dataset.motionReveal = "visible";
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8%" });
    for (const target of pending) {
      target.dataset.motionReveal = "ready";
      observer.observe(target);
    }
    return () => {
      observer.disconnect();
      for (const target of pending) delete target.dataset.motionReveal;
    };
  }, [stagger]);

  return <div ref={element} className={("motion-reveal " + (stagger ? "motion-stagger " : "") + className).trim()}>{children}</div>;
}

export function ProofField({ children }: { children: ReactNode }) {
  const field = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = field.current;
    const artwork = track.current;
    if (!node || !artwork) return;
    const pointer = matchMedia("(pointer: fine) and (hover: hover) and (prefers-reduced-motion: no-preference)");
    let bounds: DOMRect | undefined;
    let pending = 0;
    const move = (event: PointerEvent) => {
      if (!pointer.matches) return;
      bounds ??= node.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width - .5) * 18;
      const y = ((event.clientY - bounds.top) / bounds.height - .5) * 14;
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        artwork.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0)";
      });
    };
    const reset = () => {
      cancelAnimationFrame(pending);
      bounds = undefined;
      artwork.style.removeProperty("transform");
    };
    const cleanBounds = () => { bounds = undefined; };
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      node.dataset.fieldVisible = String(entry.isIntersecting);
    }) : null;
    observer?.observe(node);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", reset);
    window.addEventListener("resize", cleanBounds, { passive: true });
    window.addEventListener("scroll", cleanBounds, { passive: true });
    pointer.addEventListener("change", reset);
    return () => {
      observer?.disconnect();
      pointer.removeEventListener("change", reset);
      window.removeEventListener("resize", cleanBounds);
      window.removeEventListener("scroll", cleanBounds);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", reset);
      reset();
    };
  }, []);

  return <div ref={field} className="proof-field" aria-hidden="true">
    <div ref={track} className="proof-track">{children}</div>
  </div>;
}
