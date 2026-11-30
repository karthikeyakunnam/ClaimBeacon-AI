// Branded two-column wrapper for the pre-auth pages (login / register).
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div className="brand-lg">ClaimBeacon <span>AI</span></div>
        <p className="auth-tag">Evidence-first claim intelligence for faster, safer review.</p>
        <ul className="auth-points">
          <li>Connects claim facts to source evidence</li>
          <li>Shows confidence, coverage clauses, and risk signals</li>
          <li>Captures reviewer corrections as evaluation data</li>
          <li>Measures AI quality against labeled datasets</li>
        </ul>
      </aside>
      <div className="auth-form">{children}</div>
    </div>
  );
}
