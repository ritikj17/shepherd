"use client";

import Link from "next/link";
import { DemoModeBanner, OfflineBanner } from "@/components/shared/demo-notices";
import { DesktopSidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { MobileQuickExit } from "@/components/privacy/safety-controls";
import { RequireAuth } from "@/lib/auth/require-auth";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <div className="flex min-h-dvh w-full">
        <DesktopSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <DemoModeBanner />
          <OfflineBanner />
          <main id="main-content" className="flex-1">
            <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              {children}
            </div>
          </main>
          <nav aria-label="Mobile shortcuts" className="sticky bottom-0 z-40 flex justify-around border-t bg-card text-card-foreground pb-[env(safe-area-inset-bottom)] text-sm lg:hidden">
            {[["/dashboard","Home"],["/incidents","Incidents"],["/sentinel","Journey"],["/settings","Settings"]].map(([href,title]) =>
              <Link key={href} href={href} className="flex min-h-11 items-center px-2 text-card-foreground">{title}</Link>)}
            <MobileQuickExit />
          </nav>
        </div>
      </div>
    </RequireAuth>
  );
}
