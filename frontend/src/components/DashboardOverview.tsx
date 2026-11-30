"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getEvalMetrics, listCases } from "@/lib/api";
import type { CaseListItem, EvalMetrics, Role } from "@/lib/types";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function priority(item: CaseListItem) {
  if (item.status === "ESCALATED" || item.status === "AWAITING_HUMAN") return { label: "High", className: "high", reason: "Human review required" };
  if (item.status === "PROCESSING") return { label: "Watch", className: "medium", reason: "Pipeline in progress" };
  return { label: "Routine", className: "low", reason: "No active exception" };
}

export function DashboardOverview({ role }: { role: Role }) {
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [metrics, setMetrics] = useState<EvalMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await listCases({ limit: 100 });
      setCases(result.cases); setTotal(result.total);
      if (role === "ADMIN") setMetrics(await getEvalMetrics().catch(() => null));
    } catch (reason) { setError((reason as Error).message); }
  }, [role]);

  useEffect(() => { void load(); }, [load]);

  const reviewCount = cases.filter((item) => item.status === "ESCALATED" || item.status === "AWAITING_HUMAN").length;
  const processingCount = cases.filter((item) => item.status === "PROCESSING" || item.status === "RECEIVED").length;
  const approvedCount = cases.filter((item) => item.decision === "APPROVE" || item.status === "APPROVED").length;
  const approvalRate = cases.length ? Math.round((approvedCount / cases.length) * 100) : 0;
  const queue = cases.filter((item) => item.status === "ESCALATED" || item.status === "AWAITING_HUMAN").slice(0, 5);

  return (
    <div className="dashboard-page">
      <div className="dashboard-hero">
        <div>
          <span className="eyebrow">Operations / Live overview</span>
          <h1>Good morning, {role === "ADMIN" ? "operator" : "reviewer"}.</h1>
          <p>ClaimBeacon turns scattered claim documents into an evidence trail your team can trust.</p>
          <div className="hero-actions"><Link href="/claims" className="button-link">Open claims workspace <span>→</span></Link>{role !== "ADMIN" && <Link href="/queue" className="text-link">Go to review queue</Link>}</div>
        </div>
        <div className="hero-graph" aria-label="Claim evidence graph preview"><div className="mini-node top">Claim</div><div className="mini-line left" /><div className="mini-line right" /><div className="mini-node left-node">Documents</div><div className="mini-node center">Evidence<br /><strong>linked</strong></div><div className="mini-node right-node">Policy<br /><strong>cited</strong></div><div className="mini-line down" /><div className="mini-node bottom">Reviewer-ready</div></div>
      </div>

      {error && <p className="error">{error}</p>}
      <div className="kpi-grid dashboard-kpis">
        <div className="kpi accent"><span className="kpi-label">Claims in workspace</span><strong className="kpi-value">{total}</strong><span className="kpi-foot">all submitted cases</span></div>
        <div className="kpi warning"><span className="kpi-label">Awaiting review</span><strong className="kpi-value">{reviewCount}</strong><span className="kpi-foot">prioritized by evidence gaps</span></div>
        <div className="kpi"><span className="kpi-label">In processing</span><strong className="kpi-value">{processingCount}</strong><span className="kpi-foot">live pipeline activity</span></div>
        <div className="kpi success"><span className="kpi-label">Approval mix</span><strong className="kpi-value">{approvalRate}%</strong><span className="kpi-foot">based on loaded cases</span></div>
      </div>

      <div className="dashboard-grid">
        <section className="card queue-card"><div className="section-heading"><div><span className="eyebrow">Next best action</span><h2>Priority review queue</h2></div><Link href="/queue" className="text-link">View all →</Link></div>{queue.length ? <div className="priority-list">{queue.map((item) => { const p = priority(item); return <Link href={`/cases/${item.case_id}`} className="priority-item" key={item.case_id}><span className={`priority-dot ${p.className}`} /><div><strong>{item.patient_name ?? "Unnamed member"}</strong><span className="mono">{item.case_id.slice(0, 8)}…</span></div><div className="priority-reason"><span className={`priority-label ${p.className}`}>{p.label}</span><span>{p.reason}</span></div><span className="priority-date">{formatDate(item.created_at)} <b>→</b></span></Link>})}</div> : <div className="empty-state"><span className="empty-icon">✓</span><strong>Queue is clear</strong><p>No claims currently need human review.</p></div>}</section>

        <section className="card eval-snapshot"><div className="section-heading"><div><span className="eyebrow">Evidence quality</span><h2>AI evaluation snapshot</h2></div>{role === "ADMIN" && <Link href="/admin" className="text-link">Open evaluation →</Link>}</div>{metrics ? <><div className="eval-grade"><strong>{Math.round(metrics.weighted_grade * 100)}%</strong><span>weighted grade</span><em className={metrics.passed ? "pass" : "fail"}>{metrics.passed ? "gates passed" : "gates need attention"}</em></div><div className="metric-bars"><MetricBar label="Classification" value={metrics.classification_accuracy} /><MetricBar label="Extraction" value={metrics.extraction_accuracy} /><MetricBar label="Policy retrieval" value={metrics.retrieval_relevance_at_k} /><MetricBar label="Decision agreement" value={metrics.decision_accuracy} /></div><p className="data-note">Source: {metrics.source} · {metrics.captured_cases} captured cases</p></> : <div className="empty-state compact"><span className="empty-icon">◎</span><strong>No evaluation run recorded</strong><p>Run the dataset scorer to replace assumptions with measured quality.</p>{role === "ADMIN" && <Link href="/admin" className="button-link small">Run evaluation</Link>}</div>}</section>
      </div>
      <div className="dashboard-footnote"><span><strong>What makes ClaimBeacon different:</strong> evidence first, confidence visible, risk explainable, reviewer corrections reusable.</span><span className="muted">Updated {new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(new Date())}</span></div>
    </div>
  );
}

function MetricBar({ label, value }: { label: string; value: number }) {
  return <div className="metric-bar"><div><span>{label}</span><strong>{Math.round(value * 100)}%</strong></div><span className="bar-track"><i style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} /></span></div>;
}
