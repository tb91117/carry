export function usd(n: number | null | undefined, opts: { compact?: boolean; cents?: boolean; sign?: boolean } = {}): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = opts.sign && n > 0 ? "+" : "";
  if (opts.compact && Math.abs(n) >= 1000) {
    return sign + new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(n);
  }
  const digits = opts.cents || Math.abs(n) < 100 ? 2 : 0;
  return sign + new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function pct(n: number | null | undefined, digits = 1, sign = false): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${sign && n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

export function price(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 3 : abs >= 0.01 ? 5 : 8;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits });
}

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** Net return over a holding period, recomputed client-side for any period. */
export function netAprFor(spreadAprPct: number, roundTripFeesPct: number, holdDays: number): number {
  return ((spreadAprPct * holdDays) / 365 - roundTripFeesPct) * (365 / holdDays);
}
