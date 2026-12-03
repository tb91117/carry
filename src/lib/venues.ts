/**
 * Perp venues compared against Phoenix. Funding data for these comes from the
 * CoinGecko derivatives API, which reports `funding_rate` in percent per the
 * venue's own funding interval. The interval and taker fee are not in the API,
 * so they are listed here (defaults; some symbols on some venues differ).
 */
export interface Venue {
  /** CoinGecko derivatives exchange id. */
  id: string;
  name: string;
  /** Hours between funding payments (default for the venue). */
  intervalHours: number;
  /** Default taker fee, basis points. */
  takerFeeBps: number;
  onSolana: boolean;
}

export const VENUES: Venue[] = [
  { id: "binance_futures", name: "Binance", intervalHours: 8, takerFeeBps: 5, onSolana: false },
  { id: "bybit", name: "Bybit", intervalHours: 8, takerFeeBps: 5.5, onSolana: false },
  { id: "okex_swap", name: "OKX", intervalHours: 8, takerFeeBps: 5, onSolana: false },
  { id: "bitget_futures", name: "Bitget", intervalHours: 8, takerFeeBps: 6, onSolana: false },
  { id: "hyperliquid", name: "Hyperliquid", intervalHours: 1, takerFeeBps: 4.5, onSolana: false },
  // Pacifica: Solana perp DEX, hourly funding, tier-1 taker 0.04%. (Drift was dropped: CoinGecko no
  // longer serves its derivatives market after the 2026 exploit and relaunch as Velocity.)
  { id: "pacifica", name: "Pacifica", intervalHours: 1, takerFeeBps: 4, onSolana: true },
];

export const VENUE_BY_ID = new Map(VENUES.map((v) => [v.id, v]));

/** Phoenix itself (Solana). Fee is read live from the market config; this is a fallback. */
export const PHOENIX = { id: "phoenix", name: "Phoenix", intervalHours: 1, takerFeeBps: 3.5, onSolana: true };

/** Funding in percent per interval -> APR in percent. */
export const aprFromIntervalPct = (pct: number, intervalHours: number) => pct * (24 / intervalHours) * 365;
