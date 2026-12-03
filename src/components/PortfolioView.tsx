"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AssetCarry } from "@/lib/carry";
import { pct, usd } from "@/lib/format";
import { markTrade, PAPER_KEY, parseTrades, type PaperTrade } from "@/lib/paper";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { CgAttribution, Card, Kpi, SideTag } from "./ui";

/** Loads full asset data (incl. funding history) for every symbol in the portfolio. */
function useAssets(symbols: string[]) {
  const [assets, setAssets] = useState<Record<string, AssetCarry>>({});
  const key = symbols.join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const load = async () => {
      const entries = await Promise.all(
        key.split(",").map(async (s) => {
          try {
            const r = await fetch(`/api/asset/${encodeURIComponent(s)}`);
            if (!r.ok) return null;
            return [s, ((await r.json()) as { asset: AssetCarry }).asset] as const;
          } catch {
            return null;
          }
        }),
      );
      if (alive) setAssets(Object.fromEntries(entries.filter((e): e is NonNullable<typeof e> => e != null)));
    };
    load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [key]);
  return assets;
}

export function PortfolioView() {
  const [raw, setRaw] = useLocalStorage(PAPER_KEY);
  const trades = useMemo(() => parseTrades(raw), [raw]);
  const symbols = useMemo(() => [...new Set(trades.map((t) => t.symbol))].sort(), [trades]);
  const assets = useAssets(symbols);
  // The clock is read only in the browser (after mount), never during prerender.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const marked = trades.map((t) => ({ t, pnl: now != null && assets[t.symbol] ? markTrade(t, assets[t.symbol], now) : null }));
  const total = marked.reduce((s, m) => s + (m.pnl?.netUsd ?? 0), 0);
  const notional = trades.reduce((s, t) => s + t.notionalUsd, 0);
  const funding = marked.reduce((s, m) => s + (m.pnl ? m.pnl.phoenixFundingUsd + m.pnl.venueFundingUsd : 0), 0);

  const close = (t: PaperTrade) => setRaw(JSON.stringify(trades.filter((x) => x.id !== t.id)));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paper portfolio</h1>
        <p className="text-ink-2 mt-2 max-w-3xl">
          Try a carry trade with no money at risk. The Phoenix leg is marked with Phoenix&apos;s real hourly funding
          payments since you opened it; the other leg uses that venue&apos;s current rate from CoinGecko, so it is an
          estimate. Trades are saved in this browser only.
        </p>
      </div>

      {trades.length === 0 ? (
        <Card>
          <p className="text-sm text-ink-2">
            No paper trades yet. Open a market from the{" "}
            <Link href="/" className="underline">
              scanner
            </Link>{" "}
            and press <b>Paper-trade this</b>.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Open paper trades" value={trades.length} hint={`${usd(notional, { compact: true })} per leg in total`} />
            <Kpi label="Funding collected" value={usd(funding, { cents: true, sign: true })} hint="Both legs" />
            <Kpi
              label="Net P&L"
              value={usd(total, { cents: true, sign: true })}
              tone={total >= 0 ? "var(--status-good)" : "var(--status-critical)"}
              hint="Funding + price gap − fees"
            />
            <Kpi label="Return on size" value={notional ? pct((total / notional) * 100, 3, true) : "—"} hint="Not annualised" />
          </div>
          <Card title="Trades" right={<CgAttribution />}>
            <div className="overflow-x-auto -mx-4">
              <table className="w-full min-w-[720px] text-sm num">
                <thead className="text-xs text-ink-2">
                  <tr className="text-right">
                    <th className="text-left font-normal px-4 py-2">Trade</th>
                    <th className="font-normal px-2">Size</th>
                    <th className="font-normal px-2">Open for</th>
                    <th className="font-normal px-2" title="Real hourly payments">Phoenix funding</th>
                    <th className="font-normal px-2" title="Estimated from the current rate">Other leg (est.)</th>
                    <th className="font-normal px-2">Price gap</th>
                    <th className="font-normal px-2">Fees</th>
                    <th className="font-normal px-2">Net</th>
                    <th className="px-4" />
                  </tr>
                </thead>
                <tbody>
                  {marked.map(({ t, pnl }) => (
                    <tr key={t.id} className="border-t border-border text-right">
                      <td className="text-left px-4 py-2">
                        <Link href={`/asset/${encodeURIComponent(t.symbol)}`} className="font-medium hover:underline">
                          {t.symbol}
                        </Link>
                        <div className="text-xs">
                          <SideTag side={t.phoenixSide} /> Phoenix · <SideTag side={t.phoenixSide === "long" ? "short" : "long"} /> {t.venueName}
                        </div>
                      </td>
                      <td className="px-2">{usd(t.notionalUsd, { compact: true })}</td>
                      <td className="px-2 text-ink-2">{pnl ? fmtHours(pnl.hours) : "…"}</td>
                      <td className="px-2">{pnl ? usd(pnl.phoenixFundingUsd, { cents: true, sign: true }) : "…"}</td>
                      <td className="px-2 text-ink-2">{pnl ? usd(pnl.venueFundingUsd, { cents: true, sign: true }) : "…"}</td>
                      <td className="px-2 text-ink-2">{pnl ? usd(pnl.basisUsd, { cents: true, sign: true }) : "…"}</td>
                      <td className="px-2 text-ink-2">{pnl ? usd(pnl.feesUsd, { cents: true }) : "…"}</td>
                      <td className="px-2 font-semibold" style={{ color: pnl && pnl.netUsd >= 0 ? "var(--status-good)" : "var(--status-critical)" }}>
                        {pnl ? usd(pnl.netUsd, { cents: true, sign: true }) : "…"}
                      </td>
                      <td className="px-4">
                        <button onClick={() => close(t)} className="text-xs text-ink-2 hover:text-ink underline">
                          Close
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-3 mt-3">
              Fees are the full round trip (open and close, both legs), charged up front. &ldquo;Price gap&rdquo; is the
              combined price P&amp;L of the two legs: it moves only when the two venues&apos; prices drift apart.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function fmtHours(h: number) {
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} d`;
}
