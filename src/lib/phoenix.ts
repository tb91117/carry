/**
 * Phoenix perps (Solana) public API: markets, live funding, 7-day hourly funding
 * history, and per-wallet funding history.
 */
const API = "https://perp-api.phoenix.trade";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Phoenix ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

interface ApiMarket {
  symbol: string;
  marketStatus: string;
  marketPubkey: string;
  takerFee: number;
  fundingIntervalSeconds: number;
  metadata?: { name?: string; assetClass?: string; logoUri?: string };
}

interface ApiStats {
  symbol: string;
  mark_price: number;
  oracle_price: number;
  open_interest: number;
  day_volume_usd: number;
  /** Percent per funding interval (1 h). */
  current_funding_rate: number;
}

interface ApiFundingSeries {
  symbol: string;
  points: { timestamp: number; fundingAmountPerUnit: string; fundingRate: string; markPrice: string }[];
}

export interface PhoenixMarket {
  symbol: string;
  name: string;
  assetClass: string;
  marketPubkey: string;
  takerFeeBps: number;
  intervalHours: number;
  markPrice: number;
  oraclePrice: number;
  openInterestUsd: number;
  dayVolumeUsd: number;
  /** Percent per hour, current. */
  fundingPctPerHour: number;
  /** Hourly funding history, oldest first: [unix seconds, percent per hour]. */
  history: [number, number][];
}

export async function fetchPhoenixMarkets(): Promise<PhoenixMarket[]> {
  const [markets, stats, funding] = await Promise.all([
    get<ApiMarket[]>("/v1/view/exchange/markets"),
    get<ApiStats[] | { markets: ApiStats[] }>("/v1/markets/stats/latest"),
    get<{ series: ApiFundingSeries[] }>("/v1/funding/overview"),
  ]);
  const statsBy = new Map((Array.isArray(stats) ? stats : stats.markets).map((s) => [s.symbol, s]));
  const histBy = new Map(funding.series.map((s) => [s.symbol, s.points]));
  const out: PhoenixMarket[] = [];
  for (const m of markets) {
    const s = statsBy.get(m.symbol);
    if (!s || m.marketStatus !== "active" || !(s.mark_price > 0)) continue;
    out.push({
      symbol: m.symbol,
      name: m.metadata?.name ?? m.symbol,
      assetClass: m.metadata?.assetClass ?? "other",
      marketPubkey: m.marketPubkey,
      takerFeeBps: m.takerFee * 10_000,
      intervalHours: (m.fundingIntervalSeconds || 3600) / 3600,
      markPrice: s.mark_price,
      oraclePrice: s.oracle_price,
      openInterestUsd: (s.open_interest ?? 0) * s.mark_price,
      dayVolumeUsd: s.day_volume_usd ?? 0,
      fundingPctPerHour: s.current_funding_rate ?? 0,
      history: (histBy.get(m.symbol) ?? [])
        // The overview's fundingRate field uses different scales on different markets
        // (percent on some, basis points on others), so derive the rate from the actual
        // payment per unit instead: percent per hour = payment / mark price × 100.
        .map((p) => [p.timestamp, (Number(p.fundingAmountPerUnit) / Number(p.markPrice)) * 100] as [number, number])
        .filter(([, r]) => Number.isFinite(r))
        .sort((a, b) => a[0] - b[0]),
    });
  }
  return out;
}

export interface WalletFundingEvent {
  timestamp: string;
  symbol: string;
  subaccountIndex: number;
  /** USD; negative = paid. */
  fundingPayment: number;
  fundingRatePercentage: number;
  positionSize: number;
  positionSide: "Long" | "Short";
}

/** Hourly funding payments for a wallet (most recent first). */
export async function fetchWalletFunding(authority: string): Promise<WalletFundingEvent[]> {
  const r = await get<{ events: Record<string, string | number>[] }>(
    `/v1/trader/${encodeURIComponent(authority)}/funding-history`,
  );
  return (r.events ?? []).map((e) => ({
    timestamp: String(e.timestamp),
    symbol: String(e.symbol),
    subaccountIndex: Number(e.subaccountIndex ?? 0),
    fundingPayment: Number(e.fundingPayment),
    fundingRatePercentage: Number(e.fundingRatePercentage),
    positionSize: Number(e.positionSize),
    positionSide: e.positionSide === "Short" ? "Short" : "Long",
  }));
}
