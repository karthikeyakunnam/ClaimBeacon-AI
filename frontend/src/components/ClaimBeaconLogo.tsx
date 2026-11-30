export function ClaimBeaconLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand-lockup">
      <span className="brand-mark" aria-hidden>
        <span />
        <span />
        <span />
      </span>
      {!compact && <span className="brand-wordmark">ClaimBeacon <em>AI</em></span>}
    </span>
  );
}
