"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export default function ResetPassword() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    const client = getBrowserSupabaseClient();
    if (!client) {
      setError("Password recovery requires a configured account provider.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      router.replace("/dashboard");
    } catch {
      setError("Could not update the password. Request a fresh recovery email and try again.");
    } finally {
      setBusy(false);
    }
  }
  return <main id="main-content" className="mx-auto max-w-md space-y-5 p-6">
    <h1 className="text-3xl font-semibold">Choose a new password</h1>
    <form className="grid gap-4" onSubmit={submit}>
      <label>New password<input type="password" name="password" autoComplete="new-password" minLength={8} required className="block w-full border p-2" /></label>
      <button disabled={busy} className="rounded border p-3">Save password</button>
    </form>
    <p role="alert">{error}</p>
  </main>;
}
