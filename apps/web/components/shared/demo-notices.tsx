"use client";

import * as React from "react";
import { ShieldAlert, WifiOff } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { isMockApiEnabled } from "@/lib/api/config";
import { useAuth } from "@/lib/auth/auth-provider";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";

export function MockDataBadge({ className }: { className?: string }) {
  return isMockApiEnabled ? <Badge className={className}>Sample data</Badge> : null;
}

export function DemoModeBanner() {
  const { isDemoSession } = useAuth();
  return isDemoSession || isMockApiEnabled ? <aside className="bg-amber-100 p-2 text-center text-sm text-amber-950">Demo workspace · Use sample data only. Alerts are simulated.</aside> : null;
}

export function OfflineBanner() {
  const online = useOnlineStatus();
  const [wasOffline, setWasOffline] = React.useState(false);

  React.useEffect(() => {
    if (!online) {
      // Remember that this tab went offline so a "restored" notice can appear.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWasOffline(true);
    }
  }, [online]);

  if (!online) {
    return (
      <div className="border-b border-[#D69A3D]/25 bg-[#D69A3D]/10 px-4 py-2 text-[#D69A3D] sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] items-start gap-2.5 text-xs leading-relaxed">
          <WifiOff className="mt-0.5 size-3.5 shrink-0" />
          <p>
            You are offline. Incident drafts are saved locally and are not
            uploaded. Nothing will sync automatically when you reconnect.
          </p>
        </div>
      </div>
    );
  }

  if (wasOffline) {
    return (
      <div className="border-b border-[#36866B]/25 bg-[#36866B]/10 px-4 py-2 text-[#236b52] sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] items-start gap-2.5 text-xs leading-relaxed">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
          <p>
            Connection restored. Locally saved drafts are still local — open the
            incident form and submit explicitly to upload.
          </p>
          <button
            type="button"
            onClick={() => setWasOffline(false)}
            className="ml-auto shrink-0 cursor-pointer font-medium underline underline-offset-4"
          >
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  return null;
}
