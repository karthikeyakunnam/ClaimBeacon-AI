"use client";

import { useRequireRole } from "@/lib/auth";
import { ClaimsBrowser } from "@/components/ClaimsBrowser";

export default function QueuePage() {
  const user = useRequireRole("REVIEWER");
  if (!user) return null;
  return (
    <div>
      <div className="page-heading"><div><span className="eyebrow">Human-in-the-loop / triage</span><h1>Review queue</h1><p className="muted">Claims are here because the system found uncertainty, not because the score made a final decision.</p></div><span className="header-chip warm">Priority sorted</span></div>
      <div className="card">
      <ClaimsBrowser
        fixedStatus="ESCALATED"
        showReason
        emptyHint="Nothing awaiting review. 🎉"
      />
      </div>
    </div>
  );
}
