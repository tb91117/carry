/** Paper carry trades, stored in the browser (localStorage). */
import type { AssetCarry } from "./carry";

export interface PaperTrade {
  id: string;
  symbol: string;
  venueId: string;
  venueName: string;
  phoenixSide: "long" | "short";
  notionalUsd: number;
  openedAt: number;
  entryPhoenixPrice: number;
  entryVenuePrice: number;
  /** Round-trip taker fees for both legs, percent of notional. */
  feesPct: number;
  entrySpreadAprPct: number;
}

export const PAPER_KEY = "carry.paper.v1";

export function parseTrades(raw: string | null): PaperTrade[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as PaperTrade[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export interface PaperPnl {
  hours: number;
  /** Funding on the Phoenix leg from Phoenix's actual hourly rates, USD. */
  phoenixFundingUsd: number;
  /** Funding on the other leg, estimated from its current rate, USD. */
  venueFundingUsd: number;
  feesUsd: number;
  /** Price P&L of both legs together (the basis change), USD. */
  basisUsd: number;
  netUsd: number;
}

/**
 * Mark a paper trade to market. Phoenix funding uses the real hourly history
 * (and the current rate for hours after the last settlement); the other venue
 * uses its current rate for the whole period, so it is an estimate.
 */
export function markTrade(t: PaperTrade, a: AssetCarry, now = Date.now()): PaperPnl | null {
  const venue = a.venues.find((v) => v.venueId === t.venueId);
  if (!venue) return null;
  const hours = Math.max(0, (now - t.openedAt) / 3_600_000);
  const phxSign = t.phoenixSide === "short" ? 1 : -1; // shorts receive positive funding
  let phoenixFundingUsd = 0;
  let lastSettled = t.openedAt;
  for (const [ts, pctPerHour] of a.phoenix.history) {
    const ms = ts * 1000;
    if (ms <= t.openedAt || ms > now) continue;
    phoenixFundingUsd += (phxSign * pctPerHour * t.notionalUsd) / 100;
    lastSettled = Math.max(lastSettled, ms);
  }
  const tailHours = Math.max(0, (now - lastSettled) / 3_600_000);
  phoenixFundingUsd += (phxSign * a.phoenix.fundingPctPerHour * t.notionalUsd * tailHours) / 100;

  const venueFundingUsd = (-phxSign * venue.aprPct * t.notionalUsd * (hours / 8760)) / 100;
  const feesUsd = -(t.feesPct / 100) * t.notionalUsd;
  // Long leg gains when its price rises; the short leg mirrors the other venue.
  const phxPriceSign = t.phoenixSide === "long" ? 1 : -1;
  const phxMove = a.phoenix.markPrice / t.entryPhoenixPrice - 1;
  const venueUnit = venue.priceUsd;
  const venueMove = venueUnit / t.entryVenuePrice - 1;
  const basisUsd = phxPriceSign * phxMove * t.notionalUsd - phxPriceSign * venueMove * t.notionalUsd;
  return {
    hours,
    phoenixFundingUsd,
    venueFundingUsd,
    feesUsd,
    basisUsd,
    netUsd: phoenixFundingUsd + venueFundingUsd + feesUsd + basisUsd,
  };
}
