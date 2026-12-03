export function Card({
  title,
  subtitle,
  right,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-xl border border-border bg-surface-1 ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="text-xs text-ink-2 mt-0.5">{subtitle}</p>}
          </div>
          {right && <div className="ml-auto">{right}</div>}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface-1 p-4">
      <div className="text-xs text-ink-2">{label}</div>
      <div className="mt-1 text-2xl font-semibold num" style={tone ? { color: tone } : undefined}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-ink-3">{hint}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-surface-1 border border-border ${className}`} />;
}

/** Required CoinGecko attribution, placed next to CoinGecko-sourced numbers. */
export function CgAttribution({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noopener noreferrer"
      className={`text-xs text-ink-3 hover:text-ink-2 ${className}`}
    >
      Data provided by CoinGecko
    </a>
  );
}

export function RiskList({ risks }: { risks: string[] }) {
  if (!risks.length) return <span className="text-xs" style={{ color: "var(--status-good)" }}>● No flags</span>;
  return (
    <ul className="space-y-0.5">
      {risks.map((r) => (
        <li key={r} className="text-xs flex gap-1.5">
          <span style={{ color: "var(--status-warning)" }} aria-hidden="true">▲</span>
          <span className="text-ink-2">{r}</span>
        </li>
      ))}
    </ul>
  );
}

export function SideTag({ side }: { side: "long" | "short" }) {
  return (
    <span className="text-xs font-medium" style={{ color: side === "long" ? "var(--series-long)" : "var(--series-short)" }}>
      {side === "long" ? "Long" : "Short"}
    </span>
  );
}
