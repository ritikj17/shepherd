import Link from "next/link";

const slides = [
  ["A record the user controls", "An incident brings notes, evidence hashes and an informational PDF together. A SHA-256 check compares stored bytes with the original upload."],
  ["How the demo works", "The web app calls the core API. The API sends selected material to the local OCR and rules service. Foreground journey updates can create an expiring trusted-contact relay."],
  ["Privacy and consent", "The demo uses synthetic records. Optional external text analysis and external image processing have separate controls. A helpline referral shares only selected fields."],
  ["Pilot proposal", "Start with synthetic referrals, a designated case worker and a revocation drill. A signed data-sharing agreement and verified operational response are prerequisites for real cases."],
  ["Roadmap", "Independent accessibility review, durable integration testing and delivery monitoring precede a live pilot. Background tracking requires a native implementation."],
];
export default function Presentation() {
  return <main id="main-content" className="mx-auto max-w-3xl space-y-12 p-8"><Link className="text-primary underline" href="/">SHEPHERD</Link>
    {slides.map(([title, body], i) => <section key={title} className="space-y-3 border-b pb-8">{i === 0 ? <h1 className="text-4xl">{title}</h1> : <h2 className="text-3xl">{title}</h2>}<p className="text-lg">{body}</p></section>)}
    <Link className="text-primary underline" href="/login">Open the workspace</Link></main>;
}
