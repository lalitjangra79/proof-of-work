import type { ReactNode } from "react";

export function Workspace({ children }: { children: ReactNode }) {
  return <div className="proof-theme proof-workspace">{children}</div>;
}

export function IdentityMark({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  return <span className="identity-mark" aria-hidden="true">{initials || "?"}</span>;
}

export function WorkspaceIntro({ label, title, children, action, identity = false }: {
  label: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  identity?: boolean;
}) {
  return <header className="workspace-hero">
    <div className="frame workspace-hero-inner">
      <div className="workspace-hero-copy">
        <p className="workspace-kicker workspace-enter"><span aria-hidden="true" />{label}</p>
        <div className="workspace-identity">
          {identity && <IdentityMark name={title} />}
          <div className="workspace-title-block">
            <h1 className="workspace-title"><span>{title}</span></h1>
            {children && <div className="workspace-lead workspace-enter">{children}</div>}
          </div>
        </div>
      </div>
      {action && <div className="workspace-hero-action workspace-enter">{action}</div>}
    </div>
  </header>;
}
