"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { apiConfig } from "@/lib/api/config";

export function ServiceStatus() {
  const [check, setCheck] = useState(0);
  const [status, setStatus] = useState("Checking workspace");
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    const endpoint = new URL("/health", new URL(apiConfig.baseUrl, window.location.origin));
    fetch(endpoint, { signal: controller.signal, cache: "no-store" })
      .then(async result => result.ok && (await result.json()).status === "ok")
      .then(ok => { if (!cancelled) setStatus(ok ? "Workspace online" : "Workspace status unavailable"); })
      .catch(() => { if (!cancelled) setStatus("Workspace status unavailable"); });
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [check]);

  return (
    <div className="inline-flex min-h-11 items-center gap-3 rounded-full border border-white/20 bg-white/10 pl-4 pr-1 text-sm text-white">
      <span aria-hidden="true" className={`size-2 rounded-full ${status === "Workspace online" ? "bg-emerald-300" : "bg-amber-200"}`} />
      <span role="status">{status}</span>
      <button type="button" aria-label="Refresh workspace status" className="grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/15"
        onClick={() => { setStatus("Checking workspace"); setCheck(n => n + 1); }}>
        <RefreshCw aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
