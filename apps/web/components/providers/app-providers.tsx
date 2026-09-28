"use client";

import { SafetyScreen } from "@/components/privacy/safety-controls";
import { AuthProvider } from "@/lib/auth/auth-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <TooltipProvider delayDuration={220}>
        <SafetyScreen>{children}</SafetyScreen>
        <Toaster />
        <ServiceWorkerRegister />
      </TooltipProvider>
    </AuthProvider>
  );
}
