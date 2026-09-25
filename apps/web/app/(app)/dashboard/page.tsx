import type { Metadata } from "next";

import { DemoTour } from "@/components/dashboard/demo-tour";
import { DEMO_MODE } from "@/lib/api/config";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return <><DashboardView />{DEMO_MODE && <DemoTour />}</>;
}
