"use client";

import type { AgentOutputItem, CaseDetail, DocumentSummary } from "@/lib/types";

function output(outputs: AgentOutputItem[], agent: string): Record<string, any> {
  const match = outputs.find((item) => item.agent.toLowerCase().includes(agent));
  return (match?.output ?? {}) as Record<string, any>;
}

function sourceFor(documents: DocumentSummary[], preferred: string[]) {
  return documents.find((doc) => preferred.some((value) =>
    `${doc.doc_type ?? ""} ${doc.original_filename}`.toLowerCase().includes(value),
  )) ?? documents[0];
}

function EvidenceNode({
  eyebrow,
  title,
  value,
  meta,
  tone = "blue",
}: {
  eyebrow: string;
  title: string;
  value: string;
  meta?: string;
  tone?: string;
}) {
  return (
    <div className={`evidence-node ${tone}`}>
      <span className="node-eyebrow">{eyebrow}</span>
      <strong>{title}</strong>
      <span className="node-value">{value}</span>
      {meta && <span className="node-meta">{meta}</span>}
    </div>
  );
}

export function ClaimEvidenceGraph({ detail }: { detail: CaseDetail }) {
  const claims = output(detail.agent_outputs, "claims");
  const policy = output(detail.agent_outputs, "policy");
  const fraud = output(detail.agent_outputs, "fraud");
  const fields = (claims.extracted_fields ?? {}) as Record<string, any>;
  const claimDoc = sourceFor(detail.documents, ["claim", "invoice", "bill"]);
  const policyDoc = sourceFor(detail.documents, ["policy"]);
  const amount = fields.claim_amount != null ? `₹${Number(fields.claim_amount).toLocaleString("en-IN")}` : "Not extracted";
  const procedure = fields.cpt_codes?.length ? fields.cpt_codes.join(", ") : "Not extracted";
  const diagnosis = fields.icd_codes?.length ? fields.icd_codes.join(", ") : "Not extracted";
  const riskSignals = Array.isArray(fraud.anomalies) ? fraud.anomalies : [];
  const policySection = policy.policy_section || "No section cited";

  return (
    <section className="evidence-graph card" aria-labelledby="evidence-graph-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Signature view</span>
          <h3 id="evidence-graph-title">Claim Evidence Graph</h3>
          <p className="muted">Every conclusion stays connected to a claim fact, source document, or policy clause.</p>
        </div>
        <span className="graph-status">● traceable findings</span>
      </div>

      <div className="graph-canvas">
        <div className="graph-column">
          <div className="graph-column-label">Source evidence</div>
          <EvidenceNode
            eyebrow="Document"
            title={claimDoc?.doc_type ?? "Claim bundle"}
            value={claimDoc?.original_filename ?? "No source document"}
            meta={claimDoc ? "Page not captured · open in viewer" : "Upload evidence to link"}
            tone="violet"
          />
          <EvidenceNode
            eyebrow="Document"
            title={policyDoc?.doc_type ?? "Policy corpus"}
            value={policyDoc?.original_filename ?? "Retrieved policy clause"}
            meta={policySection}
            tone="violet"
          />
        </div>

        <div className="graph-spine" aria-hidden>
          <span /><span /><span />
        </div>

        <div className="graph-column graph-column-main">
          <div className="graph-column-label">Claim facts</div>
          <EvidenceNode eyebrow="Claim" title={detail.patient_name ?? fields.patient_name ?? "Patient not identified"} value={amount} meta="Claim amount · linked to invoice evidence" tone="teal" />
          <div className="graph-facts-row">
            <EvidenceNode eyebrow="Diagnosis" title={diagnosis} value="Extracted field" meta="Claims agent" tone="teal" />
            <EvidenceNode eyebrow="Procedure" title={procedure} value="Extracted field" meta="Claims agent" tone="teal" />
          </div>
        </div>

        <div className="graph-spine reverse" aria-hidden>
          <span /><span /><span />
        </div>

        <div className="graph-column">
          <div className="graph-column-label">AI findings</div>
          <EvidenceNode
            eyebrow="Coverage"
            title={policy.covered === true ? "Covered" : policy.covered === false ? "Not covered / review" : "Unclear"}
            value={policy.policy_clause ? String(policy.policy_clause).slice(0, 110) : "No retrieved clause"}
            meta={policy.policy_clause ? `${policySection} · citation available` : "No evidence · no definitive conclusion"}
            tone={policy.covered ? "green" : "amber"}
          />
          <EvidenceNode
            eyebrow="Risk signals"
            title={riskSignals.length ? `${riskSignals.length} signal${riskSignals.length === 1 ? "" : "s"}` : "No active signals"}
            value={fraud.risk_level ? String(fraud.risk_level) : "Not scored"}
            meta={riskSignals.length ? riskSignals.join(" · ") : "Rule-based fraud scorer"}
            tone={riskSignals.length ? "red" : "green"}
          />
        </div>
      </div>

      <div className="graph-footer">
        <span><strong>Evidence rule:</strong> findings without a source stay reviewable, not definitive.</span>
        <span className="mono">{detail.documents.length} documents · {detail.agent_outputs.length} agent outputs</span>
      </div>
    </section>
  );
}
