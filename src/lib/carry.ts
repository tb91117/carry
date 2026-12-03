/**
 * Funding-carry model: for every Phoenix market, compare its funding with the
 * same asset's perpetuals on other venues (via CoinGecko) and work out the
 * delta-neutral carry: long where funding is cheap, short where it pays.
 */
import { fetchSpotPrices, fetchVenueTickers, coingeckoPlan, type CgTicker } from "./coingecko";
import { fetchPhoenixMarkets, type PhoenixMarket } from "./phoenix";
import { PHOENIX, VENUE_BY_ID, aprFromIntervalPct } from "./venues";

/** Max price difference (after unit normalisation) for two tickers to count as the same asset. */
const SAME_ASSET_MAX_GAP = 0.05;
const QUOTES = new Set(["USD", "USDT", "USDC"]);

export interface VenueQuote {
  venueId: string;
  venueName: string;
  onSolana: boolean;
  symbol: string;
  intervalHours: number;
  /** Percent per funding interval, as reported. */
  fundingPct: number;
  /** False when CoinGecko only gave the 3-decimal rounded rate (±0.0005% per interval). */
  fundingPrecise: boolean;
  /** Annualised, percent. */
  aprPct: number;
  /** Price per 1 unit of the asset (contract multipliers removed). */
  priceUsd: number;
  /** (venue - phoenix) / phoenix, percent. */
  priceGapPct: number;
  openInterestUsd: number;
  volume24hUsd: number;
  takerFeeBps: number;
  tradeUrl: string | null;
}

export interface Opportunity {
  venueId: string;
  venueName: string;
  /** Which side to hold on Phoenix (the other venue holds the opposite side). */
  phoenixSide: "long" | "short";
  /** Funding spread now, APR percent (positive = you get paid). */
  spreadAprPct: number;
  /** Same, using Phoenix's 7-day average funding instead of its current rate. */
  spreadApr7dPct: number;
  /** Round-trip taker fees for both legs, percent of notional. */
  roundTripFeesPct: number;
  /** Days of funding needed to pay the fees. Null if the spread is not positive. */
  breakEvenDays: number | null;
  /** Annualised net return if held `holdDays` (default 7), percent. */
  netAprPct: number;
  /** Price gap when entering (venue vs Phoenix), percent. */
  priceGapPct: number;
  risks: string[];
}

export interface AssetCarry {
  symbol: string;
  name: string;
  assetClass: string;
  coinId: string | null;
  phoenix: {
    markPrice: number;
    oraclePrice: number;
    /** CoinGecko spot price for the same asset (per Phoenix unit), if known. */
    coingeckoPrice: number | null;
    oracleVsCoingeckoPct: number | null;
    fundingPctPerHour: number;
    aprPct: number;
    apr24hPct: number | null;
    apr7dPct: number | null;
    /** Share of the last 7 days' hours whose funding sign matched today's sign (0..1). */
    signStability7d: number | null;
    openInterestUsd: number;
    dayVolumeUsd: number;
    takerFeeBps: number;
    history: [number, number][];
  };
  venues: VenueQuote[];
  best: Opportunity | null;
  opportunities: Opportunity[];
}

export interface CarrySnapshot {
  generatedAt: number;
  holdDays: number;
  coingeckoPlan: string;
  venueErrors: { venueId: string; error: string }[];
  assets: AssetCarry[];
}

/**
 * Possible (asset root, units per contract) readings of a symbol: kBONK, 1000PEPE,
 * 1MBABYDOGE. An upper-case "K" prefix (KBONK on some venues) is ambiguous with
 * tokens that really start with K, so both readings are returned and the price
 * check picks the right one.
 */
function unitReadings(base: string): { root: string; mult: number }[] {
  const out = [{ root: base.toUpperCase(), mult: 1 }];
  const m = /^(1000000|1000|1M|k|K)([A-Za-z0-9]+)$/.exec(base);
  if (m) out.push({ root: m[2].toUpperCase(), mult: m[1] === "1000000" || m[1] === "1M" ? 1_000_000 : 1000 });
  return m && m[1] !== "K" ? out.slice(1) : out;
}

/** The most likely reading (for Phoenix symbols, which use a lower-case k). */
function unitMultiplier(base: string): { root: string; mult: number } {
  return unitReadings(base)[0];
}

/**
 * CoinGecko spot price expressed per Phoenix unit. Some coin ids are already
 * priced per 1,000 tokens (e.g. "1000bonk") and some ticker coin ids point at an
 * unrelated token with the same symbol, so only accept a scale that lands within
 * 20% of Phoenix's oracle; otherwise report no match rather than a bogus gap.
 */
function spotPerPhoenixUnit(cgPrice: number | undefined, phxMult: number, oracle: number): number | null {
  if (!cgPrice || !oracle) return null;
  for (const p of [cgPrice * phxMult, cgPrice]) if (Math.abs(p / oracle - 1) <= 0.2) return p;
  return null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function phoenixStats(m: PhoenixMarket) {
  const nowSec = Date.now() / 1000;
  const last24 = m.history.filter(([t]) => t > nowSec - 86_400).map(([, r]) => r);
  const last7d = m.history.filter(([t]) => t > nowSec - 7 * 86_400).map(([, r]) => r);
  const sign = Math.sign(m.fundingPctPerHour);
  const stability =
    last7d.length && sign !== 0 ? last7d.filter((r) => Math.sign(r) === sign).length / last7d.length : null;
  const toApr = (pctPerHour: number | null) => (pctPerHour == null ? null : aprFromIntervalPct(pctPerHour, 1));
  return {
    aprPct: aprFromIntervalPct(m.fundingPctPerHour, 1),
    apr24hPct: toApr(mean(last24)),
    apr7dPct: toApr(mean(last7d)),
    signStability7d: stability,
  };
}

function opportunity(
  m: PhoenixMarket,
  ph: ReturnType<typeof phoenixStats>,
  v: VenueQuote,
  holdDays: number,
): Opportunity {
  // Shorts receive funding when the rate is positive. Short the side that pays more.
  const phoenixSide: "long" | "short" = ph.aprPct >= v.aprPct ? "short" : "long";
  const dir = phoenixSide === "short" ? 1 : -1;
  const spreadAprPct = dir * (ph.aprPct - v.aprPct);
  const spreadApr7dPct = ph.apr7dPct == null ? spreadAprPct : dir * (ph.apr7dPct - v.aprPct);
  const roundTripFeesPct = (2 * (m.takerFeeBps + v.takerFeeBps)) / 100;
  const breakEvenDays = spreadAprPct > 0 ? roundTripFeesPct / (spreadAprPct / 365) : null;
  const netAprPct = ((spreadAprPct * holdDays) / 365 - roundTripFeesPct) * (365 / holdDays);

  const risks: string[] = [];
  if (ph.signStability7d != null && ph.signStability7d < 0.6) risks.push("Phoenix funding often flips sign");
  if (spreadApr7dPct < spreadAprPct / 2) risks.push("Spread is much smaller on Phoenix's 7-day average");
  if (m.openInterestUsd < 50_000 || m.dayVolumeUsd < 25_000) risks.push("Thin Phoenix liquidity");
  if (Math.abs(v.priceGapPct) > 0.5) risks.push(`Prices differ by ${v.priceGapPct.toFixed(2)}% between venues`);
  if (breakEvenDays != null && breakEvenDays > holdDays) risks.push(`Fees take ${breakEvenDays.toFixed(1)} days to earn back`);
  if (v.openInterestUsd < 1_000_000) risks.push(`Thin ${v.venueName} market`);
  if (!v.fundingPrecise) {
    // Rounded to 0.001% per interval: up to ±0.0005% each payment, annualised.
    const errApr = aprFromIntervalPct(0.0005, v.intervalHours);
    if (Math.abs(spreadAprPct) < errApr * 4) risks.push(`${v.venueName} rate is rounded by CoinGecko (±${errApr.toFixed(1)}% APR)`);
  }

  return {
    venueId: v.venueId,
    venueName: v.venueName,
    phoenixSide,
    spreadAprPct,
    spreadApr7dPct,
    roundTripFeesPct,
    breakEvenDays,
    netAprPct,
    priceGapPct: v.priceGapPct,
    risks,
  };
}

/** Last price in USD (CoinGecko sends converted values as strings). */
const usdPrice = (t: CgTicker) => Number(t.converted_last?.usd ?? t.last ?? 0) || 0;

function pickTicker(tickers: CgTicker[]): CgTicker | null {
  let best: CgTicker | null = null;
  for (const t of tickers) {
    if (t.funding_rate == null || !usdPrice(t)) continue;
    if (!best || (t.open_interest_usd ?? 0) > (best.open_interest_usd ?? 0)) best = t;
  }
  return best;
}

export async function buildCarry(holdDays = 7): Promise<CarrySnapshot> {
  const [markets, venueTickers] = await Promise.all([fetchPhoenixMarkets(), fetchVenueTickers()]);

  // Index venue tickers: venue -> asset root -> tickers.
  const byVenue = new Map<string, Map<string, { t: CgTicker; mult: number }[]>>();
  for (const vt of venueTickers) {
    const idx = new Map<string, { t: CgTicker; mult: number }[]>();
    for (const t of vt.tickers) {
      if (!QUOTES.has((t.target ?? "").toUpperCase())) continue;
      for (const { root, mult } of unitReadings(t.base)) idx.set(root, [...(idx.get(root) ?? []), { t, mult }]);
    }
    byVenue.set(vt.venueId, idx);
  }

  // Spot reference prices for matched coins.
  const coinIdBy = new Map<string, string>();
  for (const m of markets) {
    const { root } = unitMultiplier(m.symbol);
    for (const idx of byVenue.values()) {
      const id = idx.get(root)?.find((x) => x.t.coin_id)?.t.coin_id;
      if (id) {
        coinIdBy.set(m.symbol, id);
        break;
      }
    }
  }
  let spot: Record<string, number> = {};
  try {
    spot = await fetchSpotPrices([...new Set(coinIdBy.values())]);
  } catch {
    spot = {};
  }

  const assets: AssetCarry[] = [];
  for (const m of markets) {
    const { root, mult: phxMult } = unitMultiplier(m.symbol);
    const phxUnitPrice = m.markPrice / phxMult;
    const ph = phoenixStats(m);
    const venues: VenueQuote[] = [];
    for (const [venueId, idx] of byVenue) {
      const venue = VENUE_BY_ID.get(venueId)!;
      const candidates = (idx.get(root) ?? []).filter(({ t, mult }) => {
        const p = usdPrice(t) / mult;
        return p > 0 && Math.abs(p / phxUnitPrice - 1) <= SAME_ASSET_MAX_GAP;
      });
      const t = pickTicker(candidates.map((c) => c.t));
      if (!t) continue;
      const mult = candidates.find((c) => c.t === t)!.mult;
      const unitPrice = usdPrice(t) / mult;
      venues.push({
        venueId,
        venueName: venue.name,
        onSolana: venue.onSolana,
        symbol: t.symbol,
        intervalHours: venue.intervalHours,
        fundingPct: t.funding_rate ?? 0,
        fundingPrecise: t.fundingPrecise ?? false,
        aprPct: aprFromIntervalPct(t.funding_rate ?? 0, venue.intervalHours),
        priceUsd: unitPrice,
        priceGapPct: (unitPrice / phxUnitPrice - 1) * 100,
        openInterestUsd: t.open_interest_usd ?? 0,
        volume24hUsd: Number(t.converted_volume?.usd ?? 0) || 0,
        takerFeeBps: venue.takerFeeBps,
        tradeUrl: t.trade_url ?? null,
      });
    }
    const opportunities = venues.map((v) => opportunity(m, ph, v, holdDays)).sort((a, b) => b.netAprPct - a.netAprPct);
    const coinId = coinIdBy.get(m.symbol) ?? null;
    const coingeckoPrice = coinId ? spotPerPhoenixUnit(spot[coinId], phxMult, m.oraclePrice) : null;
    assets.push({
      symbol: m.symbol,
      name: m.name,
      assetClass: m.assetClass,
      coinId,
      phoenix: {
        markPrice: m.markPrice,
        oraclePrice: m.oraclePrice,
        coingeckoPrice,
        oracleVsCoingeckoPct: coingeckoPrice ? (m.oraclePrice / coingeckoPrice - 1) * 100 : null,
        fundingPctPerHour: m.fundingPctPerHour,
        ...ph,
        openInterestUsd: m.openInterestUsd,
        dayVolumeUsd: m.dayVolumeUsd,
        takerFeeBps: m.takerFeeBps || PHOENIX.takerFeeBps,
        history: m.history,
      },
      venues: venues.sort((a, b) => b.aprPct - a.aprPct),
      best: opportunities[0] ?? null,
      opportunities,
    });
  }
  assets.sort((a, b) => (b.best?.netAprPct ?? -Infinity) - (a.best?.netAprPct ?? -Infinity));
  return {
    generatedAt: Date.now(),
    holdDays,
    coingeckoPlan,
    venueErrors: venueTickers.filter((v) => v.error).map((v) => ({ venueId: v.venueId, error: v.error! })),
    assets,
  };
}

let cache: { at: number; value: Promise<CarrySnapshot> } | null = null;
// Keyless CoinGecko access allows only a few calls a minute, so cache longer without a key.
const TTL_MS = coingeckoPlan === "public" ? 300_000 : 60_000;

/** Cached snapshot so page views don't multiply API calls. */
export function getCarry(): Promise<CarrySnapshot> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const value = buildCarry();
  cache = { at: Date.now(), value };
  value.catch(() => {
    if (cache?.value === value) cache = null;
  });
  return value;
}
