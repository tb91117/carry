# Carry

**Get paid the funding, not the price.**

**Live demo:** https://carry-sand.vercel.app/

**Demo video (2:25):** https://carry-sand.vercel.app/demo.html

Carry is a funding-rate scanner for [Phoenix](https://phoenix.trade) perpetuals on Solana.
For every Phoenix market it finds the same asset on Binance, Bybit, OKX, Bitget, Hyperliquid
and Pacifica (via the CoinGecko API), and works out the **delta-neutral carry**: hold one side on
Phoenix and the opposite side on the other venue. Price moves cancel out, and you keep the funding difference.

Most "funding arbitrage" tables stop at the headline spread. Carry also:

- subtracts taker fees for opening and closing both legs, over the holding period you pick;
- checks whether the spread is real or a one-hour spike, using Phoenix's 7-day hourly history and how often the funding sign flips;
- flags thin markets, price gaps between venues, and Phoenix oracle prices that disagree with CoinGecko spot;
- lets you **paper-trade** the spread, marking the Phoenix leg with the real hourly payments since you opened it;
- shows any Solana wallet the funding it actually paid on Phoenix, and what the same positions would cost, or earn as a hedge, elsewhere.

![Scanner](docs/screenshots/scanner.png)

## Pages

| Page | What it shows |
|---|---|
| `/` Scanner | Every Phoenix market, ranked by net APR after fees. Filters: holding period, asset type, Solana-only, hide thin markets. |
| `/asset/[symbol]` | 7-day hourly Phoenix funding chart, the same asset on each venue, a trade planner (size, holding period, leverage) and "Paper-trade this". |
| `/portfolio` | Paper trades with funding collected, price gap, fees and net P&L. Stored in your browser only. |
| `/wallet` | Connect a Solana wallet (read-only, no signing) or paste an address to see its Phoenix funding. |

![Market detail](docs/screenshots/asset.png)

## Setup

Requirements: Node.js 20+.

```bash
git clone https://github.com/tb91117/carry.git
cd carry
npm install
cp .env.example .env.local   # then add your CoinGecko key (optional, see below)
npm run dev                  # http://localhost:3000
```

- **Without a key**, it uses keyless CoinGecko access. That works, but the rate limit is low, so the first load is slow and some venues may be missing until the cache warms up (5 minutes).
- **With a key**, set `COINGECKO_API_KEY` (Pro/Analyst) or `COINGECKO_DEMO_KEY` (free Demo) in `.env.local`. Data then refreshes every minute.

Other commands:

```bash
npm run check    # print the live carry table in the terminal (data sanity check)
npm run build && npm start
```

No database and no other services. Phoenix's public API needs no key.

## How the CoinGecko API is used

CoinGecko is the source for everything that isn't Phoenix:

| Endpoint | Used for |
|---|---|
| `/derivatives/exchanges/{id}?include_tickers=unexpired` | Perpetual tickers per venue: funding rate, last price, open interest, 24h volume, trade link. |
| `/derivatives` | The more precise funding rate where available (the per-exchange endpoint rounds to 3 decimals). |
| `/simple/price` | Spot price, to check Phoenix's oracle against an independent source. |

All server-side, in [`src/lib/coingecko.ts`](src/lib/coingecko.ts). The key never reaches the browser.

- **Matching:** venue tickers are matched to Phoenix markets by base asset. Contract-size prefixes (`1000PEPE`, `kBONK`, `1MBABYDOGE`) are normalised. A match only counts if the normalised prices agree within 5%, so a different token with the same ticker is rejected.
- **Funding units:** CoinGecko reports funding as a percent per the venue's own interval. Carry annualises it per venue (8-hourly for Binance, Bybit, OKX and Bitget; hourly for Hyperliquid and Pacifica).
- **Attribution:** "Data provided by CoinGecko" appears next to every table and figure that uses it.

## How Solana is used

- **Phoenix perps** (Solana) are the anchor market. Carry reads Phoenix's public API for market config, live funding, and 7 days of hourly funding payments.
  - The hourly rate is derived from the actual payment per unit divided by mark price, because the series' `fundingRate` field uses different scales on different markets.
- **Pacifica** (a Solana perp DEX) is one of the comparison venues. The "Solana only" filter shows trades where both legs settle on Solana.
- **Wallet view:** connect a Solana wallet (Phantom, Solflare or Backpack; read-only, nothing to sign) or paste an address. Carry loads that wallet's real Phoenix funding history, its open positions, and the best hedge for each.

## How the numbers work

- **APR** = funding per interval × intervals per year. Positive funding means longs pay shorts.
- **Spread** = what the short leg receives minus what the long leg pays, annualised.
- **Fees** = taker fee × 2 (open and close) for both legs. Phoenix's fee is read from its market config; other venues use their published base-tier taker fee.
- **Net APR** = (spread × days held − fees) ÷ days held, annualised. Short holds are punished by fees, as they should be.
- **Break-even** = days of funding needed to pay the fees.
- **Ranking:** by default the scanner ranks on the *steady* spread, the lower of the current spread and the spread at Phoenix's 7-day average, so a one-hour spike doesn't top the list. You can switch to "spread right now".
- **7-day check:** the spread is recomputed with Phoenix's 7-day average funding instead of the current hour. A big drop between the two is flagged.
- **Paper trades:**
  - The Phoenix leg uses Phoenix's real hourly payments since the trade was opened.
  - The other leg is an estimate from that venue's current rate, because CoinGecko has no funding history.
  - Price P&L uses both venues' live prices.

![Paper portfolio: three trades opened through the app and held for 3.5 days](docs/screenshots/portfolio.png)

**Not financial advice.** Funding changes every hour, spreads close, and each leg can be liquidated
if the price moves far enough against it. Carry is a planning and paper-trading tool; it places no orders.

![Trade planner](docs/screenshots/planner.png)

## What's new since Dec 1

The whole project was built during the hackathon window, starting Dec 2, 2026. Nothing existed before.

## Tech

Next.js 16 (App Router), React 19, Tailwind 4, TypeScript. No database: market data is cached in memory on the server, and paper trades live in the browser's localStorage.

- [`src/lib/carry.ts`](src/lib/carry.ts): matching, APR, spread, fees, risks.
- [`src/lib/phoenix.ts`](src/lib/phoenix.ts): Phoenix API.
- [`src/lib/paper.ts`](src/lib/paper.ts): paper-trade marking.
- [`src/lib/wallet.ts`](src/lib/wallet.ts): wallet funding.

## AI use

Most of the code was written by an AI coding agent (Claude Code), directed by the author.

## License

MIT
