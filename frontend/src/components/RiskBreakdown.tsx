"use client";

import type { AgentOutputItem, CaseDetail } from "@/lib/types";

const LABELS: Record<string, { label: string; detail: string; weight: string }> = {
  duplicate_claim: { label: "Duplicate claim indicator", detail: "The bundle contains more than one claim document.", weight: "rule signal" },
  readmission_30d: { label: "Previous claim within 30 days", detail: "Recent member claim history increases review priority.", weight: "history signal" },
  date_conflict: { label: "Date inconsistency", detail: "Service and discharge dates do not align.", weight: "consistency signal" },
  proc_diag_mismatch: { label: "Procedure / diagnosis mismatch", detail: "The procedure code is not supported by the diagnosis code.", weight: "clinical signal" },
  structuring: { label: "Amount pattern anomaly", detail: "The claimed amount falls inside a configured structuring band.", weight: "amount signal" },
  name_mismatch: { label: "Identity mismatch", detail: "The claim identity does not match the member record.", weight: "KYC signal" },
};

export function RiskBreakdown({ detail }: { detail: CaseDetail }) {
  const fraudItem = detail.agent_outputs.find((item) => item.agent.toLowerCase().includes("fraud"));
  const fraud = (fraudItem?.output ?? {}) as Record<string, any>;
  const signals = (Array.isArray(fraud.anomalies) ? fraud.anomalies : []) as string[];
  const score = Number(fraud.fraud_score ?? 0);
  const riskLevel = String(fraud.risk_level ?? "NOT SCORED");

  return (
    <section className="card risk-card" aria-labelledby="risk-title">
      <div className="section-heading">
        <div><span className="eyebrow">Decision transparency</span><h3 id="risk-title">Explainable risk engine</h3></div>
        <span className={`risk-badge ${riskLevel.toLowerCase()}`}>{riskLevel}</span>
      </div>
      <div className="risk-score-row">
        <div className="risk-score"><strong>{Math.round(score * 100)}</strong><span>/ 100</span></div>
        <div className="risk-meter"><span style={{ width: `${Math.min(100, Math.max(0, score * 100))}%` }} /></div>
        <div className="risk-threshold"><span>Escalation threshold</span><strong>30</strong></div>
      </div>
      <div className="risk-list">
        {signals.length ? signals.map((signal) => {
          const item = LABELS[signal] ?? { label: signal.replaceAll("_", " "), detail: "Signal emitted by the fraud rule engine.", weight: "rule signal" };
          return <div className="risk-row" key={signal}><span className="risk-icon">!</span><div><strong>{item.label}</strong><p>{item.detail}</p></div><span className="risk-weight">{item.weight}</span></div>;
        }) : <div className="empty-risk"><strong>No active risk signals</strong><span>The claim is still subject to coverage and confidence checks.</span></div>}
      </div>
      <p className="risk-disclaimer">Risk is a prioritization signal, not a fraud determination. Reviewers can mark a signal as valid or false positive.</p>
    </section>
  );
}
