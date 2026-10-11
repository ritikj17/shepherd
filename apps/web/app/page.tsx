import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DEMO_MODE } from "@/lib/api/config";
import { BrandLockup } from "@/components/shared/brand";
import { ServiceStatus } from "@/components/landing/service-status";

export default function Home() {
  return (
    <main id="main-content" className="min-h-dvh bg-[#2e1829] text-[#fff4f9]">
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 py-7 sm:px-12">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-5">
          <BrandLockup tone="dark" subtitle={false} />
          <Link href="/presentation" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 px-4 text-sm font-medium text-white hover:bg-white/10">
            Presentation <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </header>
        <section className="sidebar-grid my-8 flex flex-1 flex-col items-start justify-center rounded-3xl border border-white/10 bg-[#3b2035] px-6 py-14 sm:p-16">
          <h1 className="max-w-4xl text-balance text-5xl font-semibold leading-[1.04] text-[#fff4f9] sm:text-7xl">
            Make space for your side of the story.
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-[#ead1df]">
            Document incidents privately and share a record when you’re ready.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link href="/dashboard" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f3b7d0] px-6 font-semibold text-[#331b2b] hover:bg-[#ffd8e9]">
              Open SHEPHERD <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
            {DEMO_MODE && <Link href="/login" className="rounded-full px-4 py-3 font-medium text-white hover:bg-white/10">Try demo</Link>}
          </div>
        </section>
        <footer className="flex flex-wrap items-center justify-between gap-4 text-sm text-[#ead1df]">
          <p>SHEPHERD is not an emergency service.</p>
          <ServiceStatus />
        </footer>
      </div>
    </main>
  );
}
