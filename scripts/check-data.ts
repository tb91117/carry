// Prints the live carry table and data-quality stats: npx tsx scripts/check-data.ts
import { buildCarry } from "../src/lib/carry";

async function main() {
  const t0 = Date.now();
  const s = await buildCarry(7);
  console.log(`built in ${Date.now() - t0} ms, CoinGecko plan: ${s.coingeckoPlan}`);
  console.log("venue errors:", s.venueErrors);
  const withVenues = s.assets.filter((a) => a.venues.length);
  console.log(`assets ${s.assets.length}, with at least one venue match ${withVenues.length}`);
  const r = (n: number | null | undefined, d = 1) => (n == null ? "-" : n.toFixed(d));
  for (const a of withVenues.slice(0, 15)) {
    const b = a.best!;
    console.log(
      `${a.symbol.padEnd(8)} phx ${r(a.phoenix.aprPct).padStart(7)}% (7d ${r(a.phoenix.apr7dPct)}%, stab ${r(a.phoenix.signStability7d, 2)})` +
        ` | ${b.phoenixSide.padEnd(5)} PHX vs ${b.venueName.padEnd(11)} spread ${r(b.spreadAprPct).padStart(7)}% net7d ${r(b.netAprPct).padStart(7)}%` +
        ` BE ${r(b.breakEvenDays)}d gap ${r(b.priceGapPct, 2)}% oracle-vs-CG ${r(a.phoenix.oracleVsCoingeckoPct, 2)}% | ${b.risks.join("; ")}`,
    );
  }
  const btc = s.assets.find((a) => a.symbol === "BTC");
  console.log("BTC venues:", btc?.venues.map((v) => `${v.venueName} ${v.fundingPct}%/${v.intervalHours}h -> ${v.aprPct.toFixed(2)}% APR, px ${v.priceUsd}`));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
