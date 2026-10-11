import type { Metadata } from "next";
import Link from "next/link";

import { BrandLockup } from "@/components/shared/brand";

export const metadata: Metadata = {
  title: "Account",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="sidebar-grid relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-1/3 size-[420px] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-1/2 size-[280px] rounded-full border border-white/[0.05]"
        />

        <BrandLockup tone="dark" />

        <div className="relative max-w-lg space-y-5">
          <h1 className="text-balance text-4xl font-semibold leading-tight text-white xl:text-5xl">
            A private record, on your terms.
          </h1>
          <p className="max-w-sm text-base leading-relaxed text-sidebar-muted">
            Document what happened and decide when to share it.
          </p>
          <Link href="/presentation" className="inline-flex min-h-11 items-center font-medium text-white underline underline-offset-4">
            Explore how SHEPHERD works
          </Link>
        </div>

        <div className="relative space-y-1 border-t border-sidebar-border pt-5 text-[11px] leading-relaxed text-sidebar-muted">
          <p className="font-medium text-white/80">
            SHEPHERD is not an emergency service.
          </p>
          <p>
            If you are in immediate danger, contact local emergency services.

          </p>
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 lg:hidden">
            <BrandLockup tone="light" />
          </div>
          {children}
          <p className="mt-8 text-center text-[11px] leading-relaxed text-muted-foreground lg:hidden">
            SHEPHERD is an informational tool, not an emergency service. Call
            local emergency services if you are in immediate danger.
          </p>
        </div>
      </main>
    </div>
  );
}
