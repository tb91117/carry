import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { WalletButton } from "@/components/WalletButton";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "Funding-rate carry scanner for Phoenix perps on Solana: compares Phoenix funding with Binance, Bybit, OKX, Bitget, Hyperliquid and Pacifica (CoinGecko data), after fees and with the risks spelled out. Paper-trade the spread.";

export const metadata: Metadata = {
  title: "Carry — funding-rate carry scanner for Phoenix perps",
  description,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col overflow-x-clip">
        <header className="border-b border-border bg-bg/90 backdrop-blur sticky top-0 z-20">
          <div className="mx-auto max-w-6xl px-4 h-14 flex items-center gap-3 sm:gap-6">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <LogoMark />
              <span className="hidden min-[400px]:inline">Carry</span>
            </Link>
            <nav className="flex gap-3 sm:gap-4 text-sm text-ink-2 whitespace-nowrap">
              <Link href="/" className="hover:text-ink">Scanner</Link>
              <Link href="/portfolio" className="hover:text-ink">
                <span className="hidden sm:inline">Paper portfolio</span>
                <span className="sm:hidden">Paper</span>
              </Link>
              <Link href="/wallet" className="hover:text-ink">
                <span className="hidden sm:inline">My funding</span>
                <span className="sm:hidden">Mine</span>
              </Link>
            </nav>
            <div className="ml-auto">
              <WalletButton />
            </div>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-border text-xs text-ink-3">
          <div className="mx-auto max-w-6xl px-4 py-6 flex flex-wrap gap-x-6 gap-y-2">
            <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" className="hover:text-ink-2">
              Venue funding, prices and open interest: data provided by CoinGecko
            </a>
            <span>Phoenix funding and positions: Phoenix (Solana) public API</span>
            <span>Information only, not financial advice. Paper trading only; Carry never asks for a signature.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}

function LogoMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="var(--surface-2)" />
      <path d="M5 15c3 0 3-6 7-6s4 6 7 6" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      <path d="M5 18h14" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
