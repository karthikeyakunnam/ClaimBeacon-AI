"use client";

import { useCallback, useEffect, useState } from "react";
import { getCase } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import type { CaseDetail } from "@/lib/types";
import { AgentOutputPanel } from "@/components/AgentOutputPanel";
import { AgentStatusTracker } from "@/components/AgentStatusTracker";
import { AuditLog } from "@/components/AuditLog";
import { DecisionPanel } from "@/components/DecisionPanel";
import { DocumentViewer } from "@/components/DocumentViewer";
import { OverrideModal } from "@/components/OverrideModal";
import { UploadWidget } from "@/components/UploadWidget";
import { ClaimEvidenceGraph } from "@/components/ClaimEvidenceGraph";
import { ConfidenceExtraction } from "@/components/ConfidenceExtraction";
import { RiskBreakdown } from "@/components/RiskBreakdown";
import { ReviewerFeedbackPanel } from "@/components/ReviewerFeedbackPanel";

const AWAITING = new Set(["ESCALATED", "AWAITING_HUMAN"]);
const ACTIVE = new Set(["RECEIVED", "PROCESSING"]);

export default function CasePage({ params }: { params: { id: string } }) {
  const caseId = params.id;
  const user = useRequireRole(); // any signed-in role; backend enforces ownership
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOverride, setShowOverride] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await getCase(caseId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [caseId]);

  useEffect(() => {
    if (user) void load();
  }, [load, user]);

  if (!user) return null;
  if (error) return <p className="error">{error}</p>;
  if (!detail) return <p className="muted">Loading…</p>;

  const canReview = user.role === "REVIEWER";
  const canAddDocs = user.role === "EMPLOYER" && detail.submitted_by === user.id;

  return (
    <div>
      <div className="case-heading">
        <div><span className="eyebrow">Claim intelligence / evidence trail</span><h1>{detail.patient_name ?? "Unnamed member"}</h1><p className="muted mono">{caseId} · submitted {new Date(detail.created_at).toLocaleDateString("en-IN")}</p></div>
        {canReview && AWAITING.has(detail.status) && (
          <button onClick={() => setShowOverride(true)}>Finalize review →</button>
        )}
      </div>

      {ACTIVE.has(detail.status) && (
        <div className="card"><AgentStatusTracker caseId={caseId} /></div>
      )}

      <ClaimEvidenceGraph detail={detail} />

      <div className="grid-2">
        <div className="card">
          <div className="section-heading"><div><span className="eyebrow">Source layer</span><h3>Evidence explorer</h3></div><span className="muted">{detail.documents.length} documents</span></div>
          <DocumentViewer documents={detail.documents} />
        </div>
        <div className="stack">
          <div className="card"><DecisionPanel detail={detail} /></div>
          <RiskBreakdown detail={detail} />
        </div>
      </div>

      <ConfidenceExtraction detail={detail} />

      {canReview && <ReviewerFeedbackPanel detail={detail} onSaved={() => void load()} />}

      <div className="card agent-trace-card">
        <div className="section-heading"><div><span className="eyebrow">System trace</span><h3>Agent outputs</h3></div><span className="muted">raw outputs remain auditable</span></div>
        <AgentOutputPanel outputs={detail.agent_outputs} />
      </div>

      {canAddDocs && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Add documents</h3>
          <UploadWidget caseId={caseId} onDone={() => void load()} />
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Audit log</h3>
        <AuditLog events={detail.audit_events} />
      </div>

      {showOverride && (
        <OverrideModal
          caseId={caseId}
          onClose={() => setShowOverride(false)}
          onDone={() => { setShowOverride(false); void load(); }}
        />
      )}
    </div>
  );
}
