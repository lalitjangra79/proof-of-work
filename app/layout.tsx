import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./globals.css";
import "./motion.css";
import "./proof-theme.css";
import "./workspace.css";
import "./studio.css";
import { Footer, Header } from "@/components/site";
import { SiteMotion } from "@/components/motion";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Proof of Work — Skills you can show", template: "%s | Proof of Work" },
  description: "Solve practical engineering challenges and build a verified skill profile backed by reproducible evaluation.",
  icons: { icon: "/art/mark.webp" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body id="top">
    <SiteMotion />
    <a className="skip-link" href="#content">Skip to content</a>
    <Header /><main id="content" tabIndex={-1}>{children}</main><Footer />
  </body></html>;
}
