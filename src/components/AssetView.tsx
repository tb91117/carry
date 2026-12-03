"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { AssetCarry } from "@/lib/carry";
import { netAprFor, pct, price, usd } from "@/lib/format";
import { PAPER_KEY, parseTrades, type PaperTrade } from "@/lib/paper";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { usePolling } from "@/lib/usePolling";
import { FundingChart } from "./FundingChart";
import { CgAttribution, Card, Kpi, RiskList, Skeleton } from "./ui";

export function AssetView({ symbol }: { symbol: string }) {
  const { data, error } = usePolling<{ asset: AssetCarry; generatedAt: number }>(
    `/api/asset/${encodeURIComponent(symbol)}`,
    60_000,
  );
  if (error && !data) return <div className="mx-auto max-w-6xl px-4 py-8 text-ink-2">Couldn&apos;t load {symbol}: {error}</div>;
  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  return <AssetBody a={data.asset} />;
}

function AssetBody({ a }: { a: AssetCarry }) {
  const ph = a.phoenix;
  const oracleOk = ph.oracleVsCoingeckoPct == null ? null : Math.abs(ph.oracleVsCoingeckoPct) <= 0.5;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div>
        <Link href="/" className="text-xs text-ink-2 hover:text-ink">
          ← All markets
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight mt-1">
          {a.symbol} <span className="text-ink-3 font-normal text-lg">{a.name}</span>
        </h1>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Phoenix funding now" value={pct(ph.aprPct, 1)} hint={`${ph.fundingPctPerHour.toFixed(4)}% per hour, as APR`} />
        <Kpi label="Phoenix 7-day average" value={pct(ph.apr7dPct, 1)} hint={`24h average ${pct(ph.apr24hPct, 1)}`} />
        <Kpi
          label="Same sign, last 7 days"
          value={ph.signStability7d == null ? "—" : `${Math.round(ph.signStability7d * 100)}%`}
          hint="Share of hours paid in today's direction"
        />
        <Kpi
          label="Phoenix oracle vs CoinGecko"
          value={ph.oracleVsCoingeckoPct == null ? "—" : pct(ph.oracleVsCoingeckoPct, 2, true)}
          tone={oracleOk == null ? undefined : oracleOk ? "var(--status-good)" : "var(--status-warning)"}
          hint={
            ph.coingeckoPrice ? (
              <>
                {price(ph.oraclePrice)} vs {price(ph.coingeckoPrice)} · <CgAttribution />
              </>
            ) : (
              "No CoinGecko spot match"
            )
          }
        />
      </div>

      <Card title="Phoenix funding, last 7 days (hourly)" subtitle="Each bar is one hourly payment, shown as a yearly rate.">
        <FundingChart history={ph.history} refs={a.venues.slice(0, 1).concat(a.venues.slice(-1)).filter((v, i, arr) => arr.findIndex((x) => x.venueId === v.venueId) === i).map((v) => ({ label: v.venueName, aprPct: v.aprPct }))} />
      </Card>

      <Card title="Same asset on other venues" subtitle="Current funding and market size." right={<CgAttribution />}>
        {a.venues.length === 0 ? (
          <p className="text-sm text-ink-2">No matching perpetual found on the tracked venues.</p>
        ) : (
          <div className="overflow-x-auto -mx-4">
            <table className="w-full min-w-[720px] text-sm num">
              <thead className="text-xs text-ink-2">
                <tr className="text-right">
                  <th className="text-left font-normal px-4 py-2">Venue</th>
                  <th className="font-normal px-2">Funding</th>
                  <th className="font-normal px-2">Every</th>
                  <th className="font-normal px-2">APR</th>
                  <th className="font-normal px-2">Price</th>
                  <th className="font-normal px-2">vs Phoenix</th>
                  <th className="font-normal px-2">Open interest</th>
                  <th className="font-normal px-4">24h volume</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-border text-right bg-surface-2/50">
                  <td className="text-left px-4 py-2 font-medium">Phoenix (Solana)</td>
                  <td className="px-2">{ph.fundingPctPerHour.toFixed(4)}%</td>
                  <td className="px-2 text-ink-2">1h</td>
                  <td className="px-2">{pct(ph.aprPct, 1)}</td>
                  <td className="px-2">{price(ph.markPrice)}</td>
                  <td className="px-2 text-ink-3">—</td>
                  <td className="px-2">{usd(ph.openInterestUsd, { compact: true })}</td>
                  <td className="px-4">{usd(ph.dayVolumeUsd, { compact: true })}</td>
                </tr>
                {a.venues.map((v) => (
                  <tr key={v.venueId} className="border-t border-border text-right">
                    <td className="text-left px-4 py-2">
                      {v.tradeUrl ? (
                        <a href={v.tradeUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {v.venueName}
                        </a>
                      ) : (
                        v.venueName
                      )}
                      {v.onSolana && <span className="ml-1.5 text-[10px] text-ink-3">Solana</span>}
                      <div className="text-[11px] text-ink-3">{v.symbol}</div>
                    </td>
                    <td className="px-2">{v.fundingPct.toFixed(4)}%</td>
                    <td className="px-2 text-ink-2">{v.intervalHours}h</td>
                    <td className="px-2">{pct(v.aprPct, 1)}</td>
                    <td className="px-2">{price(v.priceUsd)}</td>
                    <td className="px-2 text-ink-2">{pct(v.priceGapPct, 2, true)}</td>
                    <td className="px-2">{usd(v.openInterestUsd, { compact: true })}</td>
                    <td className="px-4">{usd(v.volume24hUsd, { compact: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {a.opportunities.length > 0 && <Calculator a={a} />}
    </div>
  );
}

function Calculator({ a }: { a: AssetCarry }) {
  const router = useRouter();
  const [venueId, setVenueId] = useState(a.opportunities[0].venueId);
  const [notional, setNotional] = useState(1000);
  const [hold, setHold] = useState(7);
  const [leverage, setLeverage] = useState(3);
  const [raw, setRaw] = useLocalStorage(PAPER_KEY);
  const o = a.opportunities.find((x) => x.venueId === venueId) ?? a.opportunities[0];
  const venue = a.venues.find((v) => v.venueId === o.venueId)!;

  const calc = useMemo(() => {
    const fundingPerDay = (o.spreadAprPct / 100 / 365) * notional;
    const funding7dAvgPerDay = (o.spreadApr7dPct / 100 / 365) * notional;
    const fees = (o.roundTripFeesPct / 100) * notional;
    return {
      fundingPerDay,
      funding7dAvgPerDay,
      fees,
      net: fundingPerDay * hold - fees,
      netAvg: funding7dAvgPerDay * hold - fees,
      marginPerLeg: notional / leverage,
      // Before maintenance margin; real liquidation comes a bit earlier.
      liqMovePct: 100 / leverage,
    };
  }, [o, notional, hold, leverage]);

  function paperTrade() {
    const t: PaperTrade = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      symbol: a.symbol,
      venueId: o.venueId,
      venueName: o.venueName,
      phoenixSide: o.phoenixSide,
      notionalUsd: notional,
      openedAt: Date.now(),
      entryPhoenixPrice: a.phoenix.markPrice,
      entryVenuePrice: venue.priceUsd,
      feesPct: o.roundTripFeesPct,
      entrySpreadAprPct: o.spreadAprPct,
    };
    setRaw(JSON.stringify([...parseTrades(raw), t]));
    router.push("/portfolio");
  }

  const other = o.phoenixSide === "long" ? "short" : "long";
  return (
    <Card title="Plan the trade" subtitle="Delta-neutral: the two legs cancel each other's price moves; you keep the funding difference.">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3 text-sm min-w-0">
          <label className="flex items-center gap-2">
            <span className="text-ink-2 w-24 sm:w-28 shrink-0">Pair with</span>
            <select value={venueId} onChange={(e) => setVenueId(e.target.value)} className="bg-surface-2 border border-border rounded px-2 py-1 flex-1 min-w-0 w-full">
              {a.opportunities.map((x) => (
                <option key={x.venueId} value={x.venueId}>
                  {x.venueName}: {pct(netAprFor(x.spreadAprPct, x.roundTripFeesPct, hold), 1)} net APR now
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-ink-2 w-24 sm:w-28 shrink-0">Size per leg</span>
            <input type="number" min={10} step={100} value={notional} onChange={(e) => setNotional(Math.max(0, Number(e.target.value)))} className="bg-surface-2 border border-border rounded px-2 py-1 w-32 num" />
            <span className="text-ink-3">USD</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-ink-2 w-24 sm:w-28 shrink-0">Hold for</span>
            <input type="range" min={1} max={60} value={hold} onChange={(e) => setHold(Number(e.target.value))} className="flex-1 min-w-0" />
            <span className="num w-14 text-right">{hold} d</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-ink-2 w-24 sm:w-28 shrink-0">Leverage</span>
            <input type="range" min={1} max={10} value={leverage} onChange={(e) => setLeverage(Number(e.target.value))} className="flex-1 min-w-0" />
            <span className="num w-14 text-right">{leverage}×</span>
          </label>
          <div className="rounded-lg bg-surface-2 p-3 text-xs text-ink-2">
            <b className="text-ink">The trade:</b> {o.phoenixSide} {usd(notional)} of {a.symbol} on Phoenix and {other}{" "}
            {usd(notional)} on {o.venueName}. Each leg needs {usd(calc.marginPerLeg)} margin at {leverage}×.
          </div>
        </div>
        <div className="space-y-3 min-w-0">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-xs text-ink-2">Funding per day (now)</div>
              <div className="text-xl font-semibold num">{usd(calc.fundingPerDay, { cents: true, sign: true })}</div>
            </div>
            <div>
              <div className="text-xs text-ink-2">At Phoenix 7d average</div>
              <div className="text-xl font-semibold num">{usd(calc.funding7dAvgPerDay, { cents: true, sign: true })}</div>
            </div>
            <div>
              <div className="text-xs text-ink-2">Fees, in and out</div>
              <div className="text-xl font-semibold num">{usd(-calc.fees, { cents: true })}</div>
            </div>
            <div>
              <div className="text-xs text-ink-2">Net after {hold} days</div>
              <div className="text-xl font-semibold num" style={{ color: calc.net > 0 ? "var(--status-good)" : "var(--status-critical)" }}>
                {usd(calc.net, { cents: true, sign: true })}
              </div>
              <div className="text-[11px] text-ink-3">at 7d avg: {usd(calc.netAvg, { cents: true, sign: true })}</div>
            </div>
          </div>
          <div>
            <div className="text-xs text-ink-2 mb-1">What could go wrong</div>
            <RiskList
              risks={[
                ...o.risks,
                `A ${calc.liqMovePct.toFixed(0)}% move against one leg liquidates it at ${leverage}× unless you add margin (sooner with maintenance margin).`,
                "Funding rates change every hour; the spread can shrink or flip.",
              ]}
            />
          </div>
          <button onClick={paperTrade} className="rounded-md bg-accent text-black font-medium px-4 py-2 text-sm hover:opacity-90">
            Paper-trade this
          </button>
        </div>
      </div>
    </Card>
  );
}
