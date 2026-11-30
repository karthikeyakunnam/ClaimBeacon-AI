"use client";

import { useRequireRole } from "@/lib/auth";
import { ClaimsBrowser } from "@/components/ClaimsBrowser";

// Read-only, all-claims view shared by reviewers and admins.
export default function AllClaimsPage() {
  const user = useRequireRole("REVIEWER", "ADMIN");
  if (!user) return null;
  return (
    <div>
      <div className="page-heading"><div><span className="eyebrow">Operations / evidence workspace</span><h1>Claims workspace</h1><p className="muted">Search every case, understand its priority, and open the evidence trail.</p></div><span className="header-chip">AI-assisted · human-reviewable</span></div>
      <div className="card">
      <ClaimsBrowser />
      </div>
    </div>
  );
}
