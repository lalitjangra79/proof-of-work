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

type MotionLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string; navItem?: boolean };

export function MotionLink({ href, replace, scroll, navItem, ...props }: MotionLinkProps) {
  const router = useRouter();
  const pathname = usePathname();
  const selected = navItem && (pathname === href || pathname?.startsWith(href + "/"));

  return <Link aria-current={selected ? "page" : undefined} {...props} href={href} replace={replace} scroll={scroll} onNavigate={event => {
    if (!href.startsWith("/") || href.startsWith("//") || matchMedia(reducedMotion).matches) return;
    const currentPath = location.pathname;
    const nextPath = new URL(href, location.origin).pathname;
    if (nextPath === currentPath || nextPath === "/" || currentPath === "/") return;

    const curtain = document.querySelector<HTMLElement>(".route-curtain");
    if (!curtain?.animate) return;
    const styles = getComputedStyle(curtain);
    const duration = timeInMilliseconds(styles, "--motion-route-out");
    const resetAfter = timeInMilliseconds(styles, "--motion-route-reset");
    if (!Number.isFinite(duration) || !Number.isFinite(resetAfter)) return;
    event.preventDefault();
    cancelDeparture?.();
    const animation = curtain.animate([
      { transform: "scaleY(0)", transformOrigin: "bottom" },
      { transform: "scaleY(1)", transformOrigin: "bottom" },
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
      if (!curtain.isConnected || location.pathname !== currentPath) { cancel(); return; }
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
    const covered = Boolean(cancelDeparture);
    cancelDeparture?.();
    const curtain = document.querySelector<HTMLElement>(".route-curtain");
    if (!covered || !curtain?.animate || matchMedia(reducedMotion).matches) return;
    const styles = getComputedStyle(curtain);
    const duration = timeInMilliseconds(styles, "--motion-route-in");
    if (!Number.isFinite(duration)) return;
    const animation = curtain.animate([
      { transform: "scaleY(1)", transformOrigin: "top" },
      { transform: "scaleY(0)", transformOrigin: "top" },
    ], {
      duration,
      easing: styles.getPropertyValue("--motion-settle").trim(),
    });
    return () => animation.cancel();
  }, [pathname]);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    const meter = header.querySelector<HTMLElement>(".page-scroll-meter");
    const main = document.querySelector("main");
    const motion = matchMedia(reducedMotion);
    let frame = 0;
    let distance = 0;
    let scrolled: boolean | undefined;
    const update = () => {
      frame = 0;
      const next = scrollY >= 48;
      if (next !== scrolled) {
        scrolled = next;
        header.dataset.proofScrolled = String(next);
      }
      if (meter && !motion.matches) meter.style.transform = `scaleX(${distance ? Math.min(1, Math.max(0, scrollY / distance)) : 0})`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const measure = () => {
      distance = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      schedule();
    };
    const observer = new ResizeObserver(measure);
    if (main) observer.observe(main);
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    motion.addEventListener("change", measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      motion.removeEventListener("change", measure);
      delete header.dataset.proofScrolled;
    };
  }, []);
  return <div className="route-curtain" aria-hidden="true" />;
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
