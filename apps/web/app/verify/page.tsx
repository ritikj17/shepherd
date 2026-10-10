"use client";

import { useState, type FormEvent } from "react";

export default function VerifyEvidence() {
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const file = fields.get("file");
    const expected = String(fields.get("expected")).trim().toLowerCase();
    if (!(file instanceof File)) return;
    setResult("");
    setBusy(true);
    try {
      if (file.size > 10 * 1024 * 1024) {
        setResult("Choose an evidence file of 10 MiB or smaller.");
        return;
      }
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      setResult(actual === expected ? "Match. The file has the recorded digest." : "Mismatch. The file differs from the recorded digest.");
    } catch {
      setResult("Verification unavailable. Open this page using HTTPS or localhost and select the file again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-xl space-y-6 p-6 text-foreground" id="main-content">
    <h1 className="text-3xl font-semibold">Verify an evidence file</h1>
    <p>Compare a file with the SHA-256 digest in your report. Your browser reads the file locally.</p>
    <form onSubmit={verify} onChange={() => setResult("")} className="grid gap-5">
      <fieldset disabled={busy} className="grid gap-5">
        <label>Evidence file<input className="block w-full py-2" name="file" type="file" required /></label>
        <label>Recorded SHA-256 digest<input className="block w-full rounded border p-2" name="expected"
          autoCapitalize="none" autoComplete="off" spellCheck={false} pattern="[0-9a-fA-F]{64}" required /></label>
        <button className="rounded border p-3" type="submit">{busy ? "Comparing…" : "Compare file"}</button>
      </fieldset>
    </form>
    <p role="status">{result}</p>
  </main>;
}
