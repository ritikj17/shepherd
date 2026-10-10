import Link from "next/link";
import { DEMO_MODE } from "@/lib/api/config";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main id="main-content" className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center px-6 py-12 sm:px-10">
      <div className="rounded-2xl border bg-card p-7 shadow-sm sm:p-14">
        <p className="font-semibold tracking-widest text-primary">SHEPHERD</p>
        <h1 className="mt-5 max-w-3xl text-balance text-4xl font-semibold leading-tight sm:text-6xl">
          Keep a private record. Choose who can help.
        </h1>
        <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
          Document an incident, verify uploaded evidence, and prepare a report to share when you choose.
        </p>
        <nav aria-label="Get started" className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild className="min-h-11"><Link href="/dashboard">Open SHEPHERD</Link></Button>
          {DEMO_MODE && <Button asChild variant="outline" className="min-h-11"><Link href="/login">Try demo</Link></Button>}
          <Button asChild variant="ghost" className="min-h-11"><Link href="/presentation">Presentation</Link></Button>
        </nav>
      </div>
      <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        SHEPHERD is not an emergency service. For immediate danger, contact local emergency services directly.
      </p>
    </main>
  );
}
