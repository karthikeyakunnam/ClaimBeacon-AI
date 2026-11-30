"use client";

import { useState } from "react";
import { recordCaseFeedback } from "@/lib/api";
import type { CaseDetail } from "@/lib/types";

export function ReviewerFeedbackPanel({ detail, onSaved }: { detail: CaseDetail; onSaved: () => void }) {
  const [feedbackType, setFeedbackType] = useState<"ACCEPTED" | "REJECTED" | "CORRECTED">("ACCEPTED");
  const [field, setField] = useState("claim_amount");
  const [reviewerValue, setReviewerValue] = useState("");
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const claims = detail.agent_outputs.find((item) => item.agent.toLowerCase().includes("claims"));
  const fields = (claims?.output?.extracted_fields ?? {}) as Record<string, unknown>;

  const save = async () => {
    setSaving(true); setStatus(null);
    try {
      await recordCaseFeedback(detail.case_id, {
        feedback_type: feedbackType,
        field: feedbackType === "CORRECTED" ? field : undefined,
        ai_value: feedbackType === "CORRECTED" ? String(fields[field] ?? "") : undefined,
        reviewer_value: feedbackType === "CORRECTED" ? reviewerValue : undefined,
        reason,
      });
      setStatus("Saved as a versioned feedback event.");
      setReviewerValue(""); setReason("");
      onSaved();
    } catch (error) {
      setStatus((error as Error).message);
    } finally { setSaving(false); }
  };

  return (
    <section className="card feedback-card" aria-labelledby="feedback-title">
      <div className="section-heading"><div><span className="eyebrow">Human-in-the-loop</span><h3 id="feedback-title">Reviewer feedback loop</h3><p className="muted">Turn each decision into labeled evaluation data.</p></div><span className="feedback-version">audit-backed</span></div>
      <div className="feedback-actions">
        {(["ACCEPTED", "REJECTED", "CORRECTED"] as const).map((type) => <button key={type} className={feedbackType === type ? "feedback-choice active" : "feedback-choice"} onClick={() => setFeedbackType(type)}>{type === "ACCEPTED" ? "✓ Accept finding" : type === "REJECTED" ? "× False positive" : "↺ Correct field"}</button>)}
      </div>
      {feedbackType === "CORRECTED" && <div className="feedback-grid"><label>Field<select value={field} onChange={(event) => setField(event.target.value)}><option value="claim_amount">Claim amount</option><option value="patient_name">Patient name</option><option value="service_date">Service date</option><option value="provider_name">Provider</option></select></label><label>Reviewer value<input value={reviewerValue} onChange={(event) => setReviewerValue(event.target.value)} placeholder="Enter corrected value" /></label></div>}
      <label className="feedback-reason">Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="What did the reviewer confirm or change?" rows={2} /></label>
      <div className="row spread feedback-footer"><span className="muted">Original AI output is preserved with the reviewer correction.</span><button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save feedback"}</button></div>
      {status && <p className={status.startsWith("Saved") ? "success" : "error"}>{status}</p>}
    </section>
  );
}
