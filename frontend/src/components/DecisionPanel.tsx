import type { CaseDetail } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

export function DecisionPanel({ detail }: { detail: CaseDetail }) {
  return (
    <div className="stack">
      <div className="section-heading compact-heading">
        <div><span className="eyebrow">Recommendation</span><h3>Decision</h3></div>
        <StatusBadge status={detail.status} />
      </div>
      <div className="row spread">
        <span className="muted">AI recommendation</span>
        <span>
          {detail.decision ?? "—"}
          {detail.decision_confidence != null && (
            <span className="muted"> ({Math.round(detail.decision_confidence * 100)}% confidence)</span>
          )}
        </span>
      </div>
      {detail.override_decision && (
        <div className="row spread">
          <span className="muted">Human override</span>
          <span>
            {detail.override_decision} <span className="muted">by {detail.override_by}</span>
          </span>
        </div>
      )}
      {detail.decision_justification && (
        <p className="muted" style={{ marginTop: 8 }}>{detail.decision_justification}</p>
      )}
      <p className="muted" style={{ fontSize: 12 }}>
        AI-assisted, human-reviewable. An escalation is a request for evidence—not a fraud verdict.
      </p>
    </div>
  );
}
