import Image from "next/image";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Box, Clock3, Github } from "lucide-react";
import { session, isAdmin } from "@/lib/auth";
import type { Task } from "@/lib/catalog";
import { runtimeDetails } from "@/lib/runtimes";
import { MobileNav } from "./mobile-nav";
import { MotionLink } from "./motion";

export function Brand() {
  return <MotionLink className="brand" href="/" aria-label="Proof of Work home">
    <Image src="/art/mark.webp" width={32} height={32} alt="" /> <span>Proof<span className="brand-of"> of </span>Work<span className="brand-dot">.</span></span>
  </MotionLink>;
}

const navigation = [
  { name: "Challenges", href: "/tasks" },
  { name: "How it works", href: "/#evaluation" },
  { name: "For employers", href: "/employers" },
];

export async function Header() {
  let account = null;
  try { account = await session(); } catch { /* Public navigation remains available during a database interruption. */ }
  const links = navigation.map(link => <MotionLink key={link.href} href={link.href} navItem>{link.name}</MotionLink>);
  return <header className="site-header"><span className="page-scroll-meter" aria-hidden="true" /><div className="frame header-inner">
    <Brand />
    <nav className="desktop-nav" aria-label="Main navigation">{links}{account && isAdmin(account) && <MotionLink href="/admin" navItem>Admin</MotionLink>}</nav>
    <MotionLink className="button button-small button-outline header-action" href={account ? "/dashboard" : "/sign-in"} navItem>
      {account ? "Dashboard" : <><Github size={15} aria-hidden="true" /> Sign in</>}
    </MotionLink>
    <MobileNav>{links}{account && isAdmin(account) && <MotionLink href="/admin" navItem>Admin</MotionLink>}
      <MotionLink href={account ? "/dashboard" : "/sign-in"} navItem>{account ? "Dashboard" : "Sign in"}</MotionLink>
    </MobileNav>
  </div></header>;
}

export function Footer() {
  return <footer className="site-footer"><div className="frame footer-inner">
    <Brand /><nav aria-label="Footer">{navigation.map(link => <MotionLink key={link.href} href={link.href}>{link.name}</MotionLink>)}</nav>
    <a href="#top" className="top-link">Back to top <ArrowUpRight size={15} aria-hidden="true" /></a>
  </div></footer>;
}

export function PageIntro({ section, title, children }: { section: string; title: string; children?: React.ReactNode }) {
  return <div className="page-intro"><p className="eyebrow"><span />{section}</p><h1>{title}</h1>{children && <div className="page-description">{children}</div>}</div>;
}

export function Back({ href, label }: { href: string; label: string }) {
  return <MotionLink className="text-link back-link" href={href}><ArrowLeft size={16} aria-hidden="true" />{label}</MotionLink>;
}

const taskImages: Record<string, string> = {
  "repair-a-rest-api": "/art/api.webp",
  "reconcile-a-ledger": "/art/ledger.webp",
  "build-a-rate-limiter": "/art/rate.webp",
  "batch-webhook-deliveries": "/art/webhook.webp",
  "build-a-service-status-panel": "/art/status-panel.webp",
};

export function TaskCard({ task, featured = false }: { task: Task; featured?: boolean }) {
  const artwork = taskImages[task.slug];
  const { label } = runtimeDetails[task.runtime ?? "python"];
  return <MotionLink className={"task-card" + (featured ? " featured-task" : "")} href={"/tasks/" + task.slug}>
    <div className="card-art" aria-hidden="true">
      {artwork ? <Image src={artwork} alt="" fill sizes={featured ? "(max-width: 760px) 93vw, 46vw" : "(max-width: 700px) 95vw, (max-width: 1050px) 50vw, 370px"} /> : <Box size={46} />}
      <span className="tag card-language">{label}</span>
    </div>
    <div className="card-copy">
      <span className="sr-only">{label}</span>
      <p className="card-skill mono">{task.skill}</p>
      <h3>{task.title}</h3><p>{task.summary}</p>
      <div className="card-footer"><span>{task.difficulty}</span><span className="card-time"><Clock3 size={14} aria-hidden="true" />{task.minutes} min</span>
        <ArrowUpRight className="card-arrow" size={20} aria-hidden="true" />
      </div>
    </div>
  </MotionLink>;
}

export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="empty-state panel"><ArrowDownRight size={26} aria-hidden="true" /><h2>{title}</h2>{children}</div>;
}

export function Forward() { return <ArrowRight size={17} aria-hidden="true" />; }
