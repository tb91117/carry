"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pct, shortAddr, usd } from "@/lib/format";
import { usePolling } from "@/lib/usePolling";
import type { WalletFunding } from "@/lib/wallet";
import { CgAttribution, Card, Kpi, SideTag, Skeleton } from "./ui";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function WalletLookup() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        if (!BASE58.test(v)) return setErr("That doesn't look like a Solana address.");
        router.push(`/wallet/${v}`);
      }}
      className="mt-6"
    >
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErr(null);
          }}
          placeholder="Solana wallet address"
          className="flex-1 bg-surface-1 border border-border rounded-md px-3 py-2 font-mono text-sm"
          aria-label="Wallet address"
        />
        <button className="rounded-md bg-accent text-black font-medium px-4 py-2 text-sm">Check</button>
      </div>
      {err && <p className="text-sm mt-2" style={{ color: "var(--status-serious)" }}>{err}</p>}
    </form>
  );
}

export function WalletFundingView({ address }: { address: string }) {
  const { data, error } = usePolling<WalletFunding>(`/api/wallet/${address}`, 60_000);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div>
        <div className="text-xs text-ink-2">Wallet</div>
        <h1 className="text-xl font-semibold font-mono break-all">{address}</h1>
        <p className="text-ink-2 mt-1 text-sm">
          Funding this wallet paid or received on Phoenix, hour by hour, and what the same positions would cost on other
          venues right now.
        </p>
      </div>
      {error && !data && <p className="text-ink-2">Couldn&apos;t load this wallet: {error}</p>}
      {!data && !error && <Skeleton className="h-64" />}
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi
              label="Funding, last 7 days"
              value={usd(data.funding7dUsd, { cents: true, sign: true })}
              tone={data.funding7dUsd >= 0 ? "var(--status-good)" : "var(--status-critical)"}
              hint="Actual Phoenix payments (− = you paid)"
            />
            <Kpi label="Funding, last 24 hours" value={usd(data.funding24hUsd, { cents: true, sign: true })} />
            <Kpi label="Open positions" value={data.positions.length} hint="Charged funding in the last 2 hours" />
            <Kpi
              label="Hedge could earn"
              value={usd(data.positions.reduce((s, p) => s + Math.max(0, p.hedge?.netPerDayUsd ?? 0), 0), { cents: true })}
              hint="per day, best hedge for each position"
            />
          </div>

          {data.positions.length === 0 ? (
            <Card>
              <p className="text-sm text-ink-2">
                No open Phoenix positions found for {shortAddr(address)}.{" "}
                {data.pastFunding.length ? "Funding from earlier positions is listed below." : ""}
              </p>
            </Card>
          ) : (
            <Card title="Your positions, funding now" subtitle="Per day at current rates. Negative = you pay." right={<CgAttribution />}>
              <div className="space-y-4">
                {data.positions.map((p) => (
                  <div key={`${p.symbol}-${p.subaccountIndex}`} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <Link href={`/asset/${encodeURIComponent(p.symbol)}`} className="font-medium hover:underline">
                        {p.symbol}
                      </Link>
                      <SideTag side={p.side} />
                      <span className="text-sm text-ink-2 num">{usd(p.notionalUsd)}</span>
                      <span className="text-sm text-ink-2">
                        Phoenix now: <b className="num" style={{ color: p.fundingPerDayUsd >= 0 ? "var(--status-good)" : "var(--status-critical)" }}>{usd(p.fundingPerDayUsd, { cents: true, sign: true })}/day</b>
                      </span>
                      <span className="text-sm text-ink-2">
                        Last 7 days: <span className="num">{usd(p.funding7dUsd, { cents: true, sign: true })}</span>
                      </span>
                    </div>
                    {p.alternatives.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {p.alternatives.map((a) => (
                          <span key={a.venueName} className="rounded-full bg-surface-2 px-2 py-0.5 num">
                            Same {p.side} on {a.venueName}: {usd(a.fundingPerDayUsd, { cents: true, sign: true })}/day
                          </span>
                        ))}
                      </div>
                    )}
                    {p.hedge && p.hedge.netPerDayUsd > 0 && (
                      <p className="mt-2 text-sm">
                        <span style={{ color: "var(--status-good)" }}>●</span> Keep this position and open the opposite side
                        on <b>{p.hedge.venueName}</b>: the pair would net <b className="num">{usd(p.hedge.netPerDayUsd, { cents: true })}/day</b> (
                        {pct(p.hedge.spreadAprPct, 1)} APR before fees) with price moves cancelled.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {data.pastFunding.length > 0 && (
            <Card title="Funding from other positions, last 7 days">
              <ul className="text-sm space-y-1 num">
                {data.pastFunding.map((f) => (
                  <li key={f.symbol} className="flex max-w-sm">
                    <span>{f.symbol}</span>
                    <span className="ml-auto">{usd(f.funding7dUsd, { cents: true, sign: true })}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
