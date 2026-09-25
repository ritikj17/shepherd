import Link from "next/link";
import { DEMO_MODE } from "@/lib/api/config";

export default function Home() {
  return <main id="main-content" className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center gap-8 p-8">
    <p className="text-lg font-semibold tracking-widest">SHEPHERD</p>
    <h1 className="max-w-2xl text-5xl font-semibold">Keep a private record. Choose who can help.</h1>
    <p className="max-w-xl text-xl">Document incidents, verify uploaded evidence and share a limited referral with a helpline partner.</p>
    <nav className="flex flex-wrap gap-6 font-semibold underline"><Link href="/dashboard">Open SHEPHERD</Link>{DEMO_MODE && <Link href="/login">Try demo</Link>}<Link href="/presentation">Presentation</Link></nav>
    <p>SHEPHERD is not an emergency service. For immediate danger, contact local emergency services directly.</p>
  </main>;
}
