import Link from "next/link";
import { FileText, Fingerprint, Link2, MapPin, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/shared/brand";

const sections = [
  { id:"record", icon:FileText, title:"Keep an account of what happened", description:"Create an incident with the date, category and context. Attach supporting images, save an unfinished draft on this device, and choose when to prepare a PDF.", action:"Start with one fictional incident if you are exploring the workspace." },
  { id:"evidence", icon:Fingerprint, title:"Verify the original bytes", description:"The evidence vault computes a SHA-256 digest when an image is uploaded. A report lists each file’s digest. A recipient can compare the downloaded original in their browser using the verifier.", action:"A hash match confirms the bytes match the recorded reference. Authorship and context require separate evidence." },
  { id:"analysis", icon:Link2, title:"Review the analysis and relationships", description:"ThreatLens uses local OCR and rules. PatternGraph explains links between your own reports. The report builder can include the classification and review priority.", action:"Read the source material and limitations before acting on an analysis." },
  { id:"journey", icon:MapPin, title:"Plan a foreground journey", description:"Search for a destination by name or address, choose your expected arrival, and keep the tab open for location updates. An expiring relay can share the last allowed location with a trusted person.", action:"OpenStreetMap supplies real streets. Demonstration corridors, lighting and incident overlays are illustrative." },
  { id:"consent", icon:Users, title:"Decide what to share", description:"Trusted contacts opt in before automated alerts. The referral workflow lets the owner share selected case fields and withdraw access. The hosted app currently uses simulated contact delivery and has external referrals disabled.", action:"Use the local demo to rehearse contact confirmation and partner acknowledgement end to end." },
  { id:"privacy", icon:ShieldCheck, title:"Control data and device preferences", description:"Settings includes a browser PIN, discreet display, theme, account export and deletion. Local drafts stay in your browser. Optional remote analysis requires separate permission for text and images.", action:"Keep exported files private and use synthetic data when rehearsing." },
];

export default function Presentation() {
  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-8 sm:px-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/"><BrandLockup tone="light" subtitle={false} /></Link>
        <Button asChild variant="outline"><Link href="/dashboard">Open SHEPHERD</Link></Button>
      </header>
      <section className="mt-8 rounded-3xl bg-sidebar px-6 py-14 text-white sm:p-16">
        <h1 className="max-w-3xl text-balance text-4xl font-semibold text-white sm:text-6xl">From an incident to a record you control.</h1>
        <p className="mt-5 max-w-xl text-lg text-sidebar-muted">See how documentation, evidence verification, and trusted-contact coordination fit together.</p>
      </section>
      <nav aria-label="Presentation sections" className="my-7 flex flex-wrap gap-2">
        {sections.map(({id}) => <a key={id} href={`#${id}`} className="rounded-full border bg-card px-4 py-2 font-medium capitalize text-primary hover:bg-accent">{id}</a>)}
      </nav>
      <div className="grid items-stretch gap-4 md:grid-cols-2">
        {sections.map(({id, icon:Icon, title, description, action}) => (
          <section id={id} key={id} className="scroll-mt-6 rounded-2xl border bg-card p-6 sm:p-8">
            <Icon aria-hidden="true" className="size-6 text-primary" />
            <h2 className="mt-4 text-xl font-semibold text-card-foreground">{title}</h2>
            <p className="mt-3 leading-relaxed text-card-foreground">{description}</p>
            <p className="mt-4 border-t pt-4 text-sm leading-relaxed text-muted-foreground">{action}</p>
          </section>
        ))}
      </div>
      <p className="mt-8 text-sm text-muted-foreground">For immediate danger, contact local emergency services directly.</p>
    </main>
  );
}
