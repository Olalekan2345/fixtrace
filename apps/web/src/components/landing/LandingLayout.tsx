import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { LandingFooter } from "./LandingFooter";
import { LandingNav } from "./LandingNav";

/** Dark editorial shell for the marketing pages. The app itself keeps AppLayout / PublicLayout. */
export function LandingLayout() {
  return (
    <div className="lp min-h-screen overflow-x-clip">
      <a href="#main" className="sr-only z-50 rounded-full bg-bone px-4 py-2 text-sm text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <LandingNav />
      <main id="main">
        <Suspense fallback={<div className="min-h-screen" />}>
          <Outlet />
        </Suspense>
      </main>
      <LandingFooter />
    </div>
  );
}
