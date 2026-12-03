/**
 * A wallet's Phoenix funding: what it actually paid or received (hourly
 * history), what its open positions cost per day now, and what the same
 * position would cost elsewhere, or earn as a hedge.
 */
import { getCarry } from "./carry";
import { fetchWalletFunding } from "./phoenix";

export interface WalletPosition {
  symbol: string;
  subaccountIndex: number;
  side: "long" | "short";
  sizeBase: number;
  notionalUsd: number;
  /** Funding actually paid (-) or received (+) over the last 7 days on this market, USD. */
  funding7dUsd: number;
  /** At Phoenix's current rate, per day (negative = you pay). */
  fundingPerDayUsd: number;
  /** Same position on each venue at its current rate, per day. */
  alternatives: { venueName: string; fundingPerDayUsd: number }[];
  /** Best hedge: opposite side on another venue; net funding per day for both legs. */
  hedge: { venueName: string; netPerDayUsd: number; spreadAprPct: number } | null;
}

export interface WalletFunding {
  authority: string;
  generatedAt: number;
  funding7dUsd: number;
  funding24hUsd: number;
  positions: WalletPosition[];
  /** Closed or older positions that paid/received funding in the last 7 days. */
  pastFunding: { symbol: string; funding7dUsd: number }[];
}

const HOUR = 3_600_000;

export async function getWalletFunding(authority: string): Promise<WalletFunding> {
  const [events, carry] = await Promise.all([fetchWalletFunding(authority), getCarry()]);
  const now = Date.now();
  const recent = events.filter((e) => now - Date.parse(e.timestamp) <= 7 * 24 * HOUR);
  const funding7dUsd = recent.reduce((s, e) => s + e.fundingPayment, 0);
  const funding24hUsd = recent
    .filter((e) => now - Date.parse(e.timestamp) <= 24 * HOUR)
    .reduce((s, e) => s + e.fundingPayment, 0);

  // Latest event per market+subaccount; still open if it was charged in the last 2 hours.
  const latest = new Map<string, (typeof events)[number]>();
  const sum7d = new Map<string, number>();
  for (const e of recent) {
    const k = `${e.symbol}:${e.subaccountIndex}`;
    sum7d.set(k, (sum7d.get(k) ?? 0) + e.fundingPayment);
    const cur = latest.get(k);
    if (!cur || Date.parse(e.timestamp) > Date.parse(cur.timestamp)) latest.set(k, e);
  }

  const positions: WalletPosition[] = [];
  const pastFunding: WalletFunding["pastFunding"] = [];
  for (const [k, e] of latest) {
    const total = sum7d.get(k) ?? 0;
    const asset = carry.assets.find((a) => a.symbol === e.symbol);
    if (now - Date.parse(e.timestamp) > 2 * HOUR || !asset || !(e.positionSize > 0)) {
      pastFunding.push({ symbol: e.symbol, funding7dUsd: total });
      continue;
    }
    const side = e.positionSide === "Short" ? "short" : "long";
    const sign = side === "long" ? -1 : 1; // longs pay positive funding
    const notionalUsd = e.positionSize * asset.phoenix.markPrice;
    const perDay = (aprPct: number) => (sign * aprPct * notionalUsd) / 100 / 365;
    const fundingPerDayUsd = perDay(asset.phoenix.aprPct);
    const alternatives = asset.venues.map((v) => ({ venueName: v.venueName, fundingPerDayUsd: perDay(v.aprPct) }));
    // Hedge = keep the Phoenix position, open the opposite side elsewhere.
    let hedge: WalletPosition["hedge"] = null;
    for (const v of asset.venues) {
      const net = fundingPerDayUsd - perDay(v.aprPct);
      if (!hedge || net > hedge.netPerDayUsd) {
        hedge = { venueName: v.venueName, netPerDayUsd: net, spreadAprPct: (net / notionalUsd) * 365 * 100 };
      }
    }
    positions.push({
      symbol: e.symbol,
      subaccountIndex: e.subaccountIndex,
      side,
      sizeBase: e.positionSize,
      notionalUsd,
      funding7dUsd: total,
      fundingPerDayUsd,
      alternatives: alternatives.sort((a, b) => b.fundingPerDayUsd - a.fundingPerDayUsd),
      hedge,
    });
  }
  positions.sort((a, b) => b.notionalUsd - a.notionalUsd);
  pastFunding.sort((a, b) => a.funding7dUsd - b.funding7dUsd);
  return { authority, generatedAt: now, funding7dUsd, funding24hUsd, positions, pastFunding };
}
