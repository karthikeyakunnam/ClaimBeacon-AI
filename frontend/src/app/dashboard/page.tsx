"use client";

import { useRequireRole } from "@/lib/auth";
import { DashboardOverview } from "@/components/DashboardOverview";

export default function DashboardPage() {
  const user = useRequireRole("ADMIN", "REVIEWER");
  if (!user) return null;
  return <DashboardOverview role={user.role} />;
}
