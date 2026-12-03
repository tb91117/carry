/**
 * CoinGecko API client (server-side only; the key never reaches the browser).
 * - COINGECKO_API_KEY: Pro/Analyst key -> pro-api.coingecko.com
 * - COINGECKO_DEMO_KEY: free Demo key -> api.coingecko.com
 * - neither: public keyless access (low rate limit; fine for local dev)
 */
import { VENUES } from "./venues";

const PRO_KEY = process.env.COINGECKO_API_KEY;
const DEMO_KEY = process.env.COINGECKO_DEMO_KEY;
const BASE = PRO_KEY ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";

export const coingeckoPlan = PRO_KEY ? "pro" : DEMO_KEY ? "demo" : "public";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function cg<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (PRO_KEY) headers["x-cg-pro-api-key"] = PRO_KEY;
  else if (DEMO_KEY) headers["x-cg-demo-api-key"] = DEMO_KEY;
  if (coingeckoPlan === "public") await sleep(1500); // keyless: space calls out
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE}${path}`, { headers, cache: "no-store" });
    // Rate limited: back off and retry. Keyless limits reset per minute, so wait longer there.
    const maxRetries = coingeckoPlan === "public" ? 3 : 2;
    if (res.status === 429 && attempt < maxRetries) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const base = coingeckoPlan === "public" ? 12_000 : 2_000;
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : base * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`CoinGecko ${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
  }
}

export interface CgTicker {
  symbol: string;
  base: string;
  target: string;
  coin_id: string | null;
  contract_type: string;
  last: number | null;
  index: number | null;
  index_basis_percentage: number | null;
  bid_ask_spread: number | null;
  /** Percent per funding interval. */
  funding_rate: number | null;
  open_interest_usd: number | null;
  h24_volume: number | null;
  /** CoinGecko returns these as strings on the exchange endpoint; parse with Number(). */
  converted_volume?: { usd?: number | string };
  converted_last?: { usd?: number | string };
  last_traded: number | null;
  trade_url?: string | null;
  /** Set by us: true if funding_rate came from /derivatives (not rounded to 3 decimals). */
  fundingPrecise?: boolean;
}

interface CgExchange {
  name: string;
  tickers: CgTicker[];
}

export interface VenueTickers {
  venueId: string;
  tickers: CgTicker[];
  error?: string;
}

interface CgDerivative {
  exchange_id?: string;
  symbol: string;
  funding_rate: number | null;
}

/**
 * Perpetual tickers for every tracked venue (one call per venue). The
 * per-exchange endpoint rounds funding to 3 decimals, so where the
 * all-derivatives endpoint has the same ticker, its more precise rate is used.
 */
export async function fetchVenueTickers(): Promise<VenueTickers[]> {
  const precise = new Map<string, number>();
  try {
    for (const d of await cg<CgDerivative[]>("/derivatives")) {
      if (d.exchange_id && d.funding_rate != null) precise.set(`${d.exchange_id}|${d.symbol}`, d.funding_rate);
    }
  } catch {
    // optional: fall back to the rounded per-exchange rates
  }
  // Sequential to stay well under keyless/Demo rate limits.
  const out: VenueTickers[] = [];
  for (const v of VENUES) {
    try {
      const ex = await cg<CgExchange>(`/derivatives/exchanges/${v.id}?include_tickers=unexpired`);
      const tickers = ex.tickers
        .filter((t) => t.contract_type === "perpetual")
        .map((t) => {
          const p = precise.get(`${v.id}|${t.symbol}`);
          return p != null ? { ...t, funding_rate: p, fundingPrecise: true } : { ...t, fundingPrecise: false };
        });
      out.push({ venueId: v.id, tickers });
    } catch (e) {
      out.push({ venueId: v.id, tickers: [], error: (e as Error).message });
    }
  }
  return out;
}

/** USD spot prices by CoinGecko coin id (reference price for sanity checks). */
export async function fetchSpotPrices(coinIds: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (let i = 0; i < coinIds.length; i += 200) {
    const ids = coinIds.slice(i, i + 200).join(",");
    const r = await cg<Record<string, { usd?: number }>>(`/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd`);
    for (const [id, v] of Object.entries(r)) if (v.usd) out[id] = v.usd;
  }
  return out;
}
