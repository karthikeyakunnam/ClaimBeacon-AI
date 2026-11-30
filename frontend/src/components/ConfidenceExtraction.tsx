"use client";

import type { AgentOutputItem, CaseDetail } from "@/lib/types";

function getClaims(outputs: AgentOutputItem[]) {
  const item = outputs.find((candidate) => candidate.agent.toLowerCase().includes("claims"));
  return item?.output as Record<string, any> | undefined;
}

function formatValue(value: any): string {
  if (value == null || value === "") return "Not extracted";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "Not extracted";
  if (typeof value === "number" && value > 100) return `₹${value.toLocaleString("en-IN")}`;
  return String(value);
}

function band(score: number) {
  if (score >= 0.8) return { label: "High", className: "high" };
  if (score >= 0.6) return { label: "Medium", className: "medium" };
  return { label: "Low", className: "low" };
}

export function ConfidenceExtraction({ detail }: { detail: CaseDetail }) {
  const claims = getClaims(detail.agent_outputs);
  const fields = (claims?.extracted_fields ?? {}) as Record<string, any>;
  const scores = (claims?.field_confidence ?? {}) as Record<string, number>;
  const rows = [
    ["patient_name", "Patient name", ["claim", "id"]],
    ["provider_name", "Provider", ["claim", "bill"]],
    ["claim_amount", "Claim amount", ["invoice", "bill", "claim"]],
    ["service_date", "Service date", ["claim", "discharge"]],
    ["icd_codes", "Diagnosis code", ["claim", "medical"]],
    ["cpt_codes", "Procedure code", ["claim", "bill"]],
    ["provider_npi", "Provider NPI", ["claim", "bill"]],
  ] as const;

  return (
    <section className="card" aria-labelledby="confidence-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Document intelligence</span>
          <h3 id="confidence-title">Confidence-aware extraction</h3>
          <p className="muted">Scores come from deterministic presence and schema validation; the evaluator is the calibration source of truth.</p>
        </div>
        <span className="confidence-legend"><i className="dot high" /> high <i className="dot medium" /> medium <i className="dot low" /> low</span>
      </div>
      <div className="table-wrap">
        <table className="confidence-table">
          <thead><tr><th>Field</th><th>Extracted value</th><th>Confidence</th><th>Evidence</th></tr></thead>
          <tbody>
            {rows.map(([key, label, sourceTerms]) => {
              const score = Number(scores[key] ?? (fields[key] ? claims?.confidence ?? 0 : 0));
              const level = band(score);
              const source = detail.documents.find((doc) => sourceTerms.some((term) => `${doc.doc_type ?? ""} ${doc.original_filename}`.toLowerCase().includes(term)));
              return (
                <tr key={key}>
                  <td><strong>{label}</strong><span className="field-key">{key}</span></td>
                  <td className={fields[key] ? "" : "muted"}>{formatValue(fields[key])}</td>
                  <td><span className={`confidence-pill ${level.className}`}><i /> {level.label} <small>{Math.round(score * 100)}%</small></span></td>
                  <td className="muted">{source?.original_filename ?? "Source pending"}<br /><small>Page not captured</small></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!claims && <p className="empty-inline">Claims extraction has not completed for this case.</p>}
    </section>
  );
}
