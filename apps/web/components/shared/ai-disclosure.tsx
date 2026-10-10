"use client";

import { ChevronDown, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils/cn";
import { usePreferences } from "@/lib/preferences";

const COPY = {
  analysis:
    "AI-assisted analysis: This result is an informational aid based on the content you submitted. OCR and classification may be inaccurate or incomplete. Review the original evidence and use your judgment. This result does not establish that an incident occurred, identify an offender, or predict future harm.",
  risk: "This score is an experimental review-priority indicator. It is not a probability of crime, danger or future harm. Its values and weights have not been independently validated.",
  ocr: "Extracted text may contain errors. Always compare it with the original image.",
  graph:
    "Suggested relationships indicate content or user-reported similarities. They do not establish that two incidents involve the same person.",
  report:
    "This report includes AI-generated analysis labels. They are informational, may be inaccurate, and are not verified facts or a legal determination.",
} as const;

export type DisclosureVariant = keyof typeof COPY;

export function AiDisclosure({
  variant = "analysis",
  sample = false,
  className,
}: {
  variant?: DisclosureVariant;
  sample?: boolean;
  className?: string;
}) {
  const { preferences } = usePreferences();

  return (
    <details open={preferences.disclosuresExpanded} className={cn("rounded-lg border bg-muted p-3 text-sm text-foreground", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-sm font-medium">
        <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
        Analysis limitations
        <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0" />
      </summary>
      <p className="mt-2 leading-relaxed text-muted-foreground">
        {sample && "This example uses simulated data. "}
        {COPY[variant]}
      </p>
    </details>
  );
}
