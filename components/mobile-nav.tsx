"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export function MobileNav({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  return <details className="mobile-nav" ref={menu} onKeyDown={event => {
    if (event.key === "Escape" && menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label="Toggle navigation"><Menu className="mobile-menu-open" size={23} aria-hidden="true" /><X className="mobile-menu-close" size={23} aria-hidden="true" /></summary>
    <nav aria-label="Mobile navigation" onClick={event => {
      if (menu.current && event.target instanceof Element && event.target.closest("a")) menu.current.open = false;
    }}>{children}</nav>
  </details>;
}
