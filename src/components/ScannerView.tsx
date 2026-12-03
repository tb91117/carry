"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CarrySnapshot, Opportunity } from "@/lib/carry";
import { netAprFor, pct } from "@/lib/format";
import { usePolling } from "@/lib/usePolling";
import { CgAttribution, Card, Kpi, Skeleton } from "./ui";

const HOLDS = [1, 3, 7, 30];

export function ScannerView() {
  const { data, error, updatedAt } = usePolling<CarrySnapshot>("/api/carry", 60_000);
  const [hold, setHold] = useState(7);
  const [hideThin, setHideThin] = useState(true);
  const [solanaOnly, setSolanaOnly] = useState(false);
  const [assetClass, setAssetClass] = useState("all");
  const [query, setQuery] = useState("");
  // "steady" ranks on the lower of the current spread and the spread at Phoenix's 7-day average,
  // so one-hour spikes don't top the list.
  const [basis, setBasis] = useState<"steady" | "now">("steady");

  const rows = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toUpperCase();
    const out: { symbol: string; name: string; assetClass: string; opp: Opportunity; net: number }[] = [];
    for (const a of data.assets) {
      if (assetClass !== "all" && a.assetClass !== assetClass) continue;
      if (q && !a.symbol.toUpperCase().includes(q) && !a.name.toUpperCase().includes(q)) continue;
      if (hideThin && (a.phoenix.openInterestUsd < 50_000 || a.phoenix.dayVolumeUsd < 25_000)) continue;
      let best: { opp: Opportunity; net: number } | null = null;
      for (const o of a.opportunities) {
        const venue = a.venues.find((v) => v.venueId === o.venueId);
        if (solanaOnly && !venue?.onSolana) continue;
        if (hideThin && (venue?.openInterestUsd ?? 0) < 1_000_000) continue;
        const spread = basis === "steady" ? Math.min(o.spreadAprPct, o.spreadApr7dPct) : o.spreadAprPct;
        const net = netAprFor(spread, o.roundTripFeesPct, hold);
        if (!best || net > best.net) best = { opp: o, net };
      }
      if (best) out.push({ symbol: a.symbol, name: a.name, assetClass: a.assetClass, ...best });
    }
    return out.sort((x, y) => y.net - x.net);
  }, [data, hold, hideThin, solanaOnly, assetClass, query, basis]);

  const classes = useMemo(() => [...new Set(data?.assets.map((a) => a.assetClass) ?? [])].sort(), [data]);
  const positive = rows.filter((r) => r.net > 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Get paid the funding, not the price.</h1>
        <p className="text-ink-2 mt-2 max-w-3xl">
          Perpetual futures charge <b>funding</b>: every hour or eight hours, one side pays the other. Rates differ between
          exchanges. Hold the same asset long on one and short on the other, and price moves cancel out while you collect
          the difference. Carry compares every Phoenix market on Solana with six other venues, after fees, and tells you
          what could go wrong.
        </p>
        <div className="text-xs text-ink-3 mt-2">
          {error ? (
            <span style={{ color: "var(--status-serious)" }}>Update failed: {error}. Showing last data.</span>
          ) : updatedAt ? (
            <>Live · refreshed {new Date(updatedAt).toLocaleTimeString()} · rates move every hour, so treat this as a snapshot</>
          ) : (
            "Loading Phoenix and CoinGecko data…"
          )}
          {data?.venueErrors.length ? (
            <span className="ml-2" style={{ color: "var(--status-warning)" }}>
              ▲ Missing venue data: {data.venueErrors.map((v) => v.venueId).join(", ")}
            </span>
          ) : null}
        </div>
      </div>

      {data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Phoenix markets compared" value={data.assets.filter((a) => a.venues.length).length} hint={`of ${data.assets.length} live markets`} />
          <Kpi label={`Positive after fees (${hold}d hold)`} value={positive.length} hint="with the filters below" />
          <Kpi label="Best net APR" value={rows[0] ? pct(rows[0].net, 1) : "—"} hint={rows[0] ? `${rows[0].symbol} vs ${rows[0].opp.venueName}` : undefined} />
          <Kpi label="Median net APR (positive)" value={positive.length ? pct(positive[Math.floor(positive.length / 2)].net, 1) : "—"} hint="Half of the positive trades earn more" />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      )}

      <Card
        title="Carry trades on Phoenix"
        subtitle="Best venue to pair with each Phoenix market. Net APR includes taker fees to open and close both legs."
        right={<CgAttribution />}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm mb-3">
          <label className="flex items-center gap-2">
            <span className="text-ink-2">Hold for</span>
            <select value={hold} onChange={(e) => setHold(Number(e.target.value))} className="bg-surface-2 border border-border rounded px-2 py-1">
              {HOLDS.map((h) => (
                <option key={h} value={h}>
                  {h} day{h > 1 ? "s" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-ink-2">Rank by</span>
            <select value={basis} onChange={(e) => setBasis(e.target.value as "steady" | "now")} title="Steady = the lower of the current spread and the spread at Phoenix's 7-day average" className="bg-surface-2 border border-border rounded px-2 py-1">
              <option value="steady">Steady spread</option>
              <option value="now">Spread now</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-ink-2">Asset type</span>
            <select value={assetClass} onChange={(e) => setAssetClass(e.target.value)} className="bg-surface-2 border border-border rounded px-2 py-1">
              <option value="all">All</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={hideThin} onChange={(e) => setHideThin(e.target.checked)} />
            <span className="text-ink-2">Hide thin markets</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={solanaOnly} onChange={(e) => setSolanaOnly(e.target.checked)} />
            <span className="text-ink-2">Solana only (Phoenix + Pacifica)</span>
          </label>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="bg-surface-2 border border-border rounded px-2 py-1 w-32 ml-auto"
            aria-label="Search markets"
          />
        </div>

        {!data ? (
          <Skeleton className="h-64" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink-2">No pairs match these filters.</p>
        ) : (
          <div className="overflow-x-auto -mx-4">
            <table className="w-full min-w-[760px] text-sm num">
              <thead className="text-xs text-ink-2">
                <tr className="text-right">
                  <th className="text-left font-normal px-4 py-2">Market</th>
                  <th className="text-left font-normal px-2">Trade</th>
                  <th className="font-normal px-2" title="Funding difference at current rates, per year">Spread now</th>
                  <th className="font-normal px-2" title="Same, using Phoenix's 7-day average funding">On 7d avg</th>
                  <th className="font-normal px-2" title={basis === "steady" ? "After fees, on the lower of the two spreads" : "After fees, on the current spread"}>
                    Net APR
                  </th>
                  <th className="font-normal px-2" title="Days of funding needed to pay the fees">Break-even</th>
                  <th className="font-normal px-4 text-left">Watch out</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.symbol} className="border-t border-border hover:bg-surface-2 text-right align-top">
                    <td className="text-left px-4 py-2">
                      <Link href={`/asset/${encodeURIComponent(r.symbol)}`} className="font-medium hover:underline">
                        {r.symbol}
                      </Link>
                      <div className="text-xs text-ink-3 truncate max-w-40">{r.name}</div>
                    </td>
                    <td className="text-left px-2 py-2 whitespace-nowrap text-xs">
                      <div>
                        <span style={{ color: r.opp.phoenixSide === "long" ? "var(--series-long)" : "var(--series-short)" }}>
                          {r.opp.phoenixSide === "long" ? "Long" : "Short"}
                        </span>{" "}
                        Phoenix
                      </div>
                      <div>
                        <span style={{ color: r.opp.phoenixSide === "long" ? "var(--series-short)" : "var(--series-long)" }}>
                          {r.opp.phoenixSide === "long" ? "Short" : "Long"}
                        </span>{" "}
                        {r.opp.venueName}
                      </div>
                    </td>
                    <td className="px-2 py-2">{pct(r.opp.spreadAprPct, 1)}</td>
                    <td className="px-2 py-2 text-ink-2">{pct(r.opp.spreadApr7dPct, 1)}</td>
                    <td className="px-2 py-2 font-semibold" style={{ color: r.net > 0 ? "var(--status-good)" : "var(--text-secondary)" }}>
                      {pct(r.net, 1)}
                    </td>
                    <td className="px-2 py-2 text-ink-2">{r.opp.breakEvenDays == null ? "never" : `${r.opp.breakEvenDays.toFixed(1)} d`}</td>
                    <td className="px-4 py-2 text-left text-xs text-ink-2 max-w-72">
                      {r.opp.risks.length ? (
                        <span>
                          <span style={{ color: "var(--status-warning)" }} aria-hidden="true">▲ </span>
                          {r.opp.risks[0]}
                          {r.opp.risks.length > 1 ? ` (+${r.opp.risks.length - 1})` : ""}
                        </span>
                      ) : (
                        <span style={{ color: "var(--status-good)" }}>● No flags</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="How the numbers work">
        <ul className="text-sm text-ink-2 space-y-1.5 list-disc pl-5">
          <li>
            Funding is converted to a yearly rate (APR) from each venue&apos;s interval: Phoenix, Hyperliquid and Pacifica pay
            hourly, Binance, Bybit, OKX and Bitget every 8 hours (most symbols). Positive funding means longs pay shorts.
          </li>
          <li>
            <b>Spread</b> = what the short leg receives minus what the long leg pays. <b>Net APR</b> subtracts taker fees
            for opening and closing both legs, spread over the holding period you pick.
          </li>
          <li>
            Venue rates are the current rate from CoinGecko; Phoenix also has its 7-day hourly history, so you can see
            whether a spread is a spike or a steady payer.
          </li>
          <li>
            <b>Rank by steady spread</b> (default) uses the lower of the current spread and the spread at Phoenix&apos;s
            7-day average, so a market that spiked for one hour doesn&apos;t look like a steady payer.
          </li>
          <li>
            Two prices are matched only if they are within 5% of each other after unit conversion (kBONK = 1,000 BONK),
            so a same-ticker but different asset is never compared.
          </li>
        </ul>
      </Card>
    </div>
  );
}
