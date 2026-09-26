"use client";
import {useState} from "react";
import Link from "next/link";

const steps = [
  {title:"Document an incident", description:"Open the sample journey to see its description and supporting images.", href:"/incidents"},
  {title:"Verify the evidence", description:"Choose the sample incident and compare the stored image with its recorded digest.", href:"/evidence"},
  {title:"Follow a referral", description:"Send a category-only referral from the incident. Use the demo case worker to acknowledge its reference.", href:"/partner"},
];

export function DemoTour() {
  const [step, setStep] = useState<number | null>(null);
  if (step === null) return <button className="min-h-11 underline" onClick={() => setStep(0)}>Take the demo tour</button>;
  const current = steps[step];
  return <section aria-label="Demo tour" className="my-4 grid gap-2 rounded border p-4">
    <div aria-live="polite"><p>Step {step + 1} of {steps.length}</p><h2 className="font-semibold">{current.title}</h2><p>{current.description}</p></div>
    <div className="flex items-center gap-5"><Link className="underline" href={current.href}>Open this feature</Link>
      <button className="min-h-11 underline" onClick={() => setStep(step === steps.length - 1 ? null : step + 1)}>{step === steps.length - 1 ? "Finish" : "Next"}</button>
      {step < steps.length - 1 && <button className="min-h-11 underline" onClick={() => setStep(null)}>Skip tour</button>}</div>
  </section>;
}
