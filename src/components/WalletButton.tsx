"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface InjectedProvider {
  connect: () => Promise<{ publicKey: { toString(): string } }>;
}

function provider(): InjectedProvider | null {
  const w = window as unknown as { solflare?: InjectedProvider; phantom?: { solana?: InjectedProvider }; solana?: InjectedProvider };
  return w.solflare ?? w.phantom?.solana ?? w.solana ?? null;
}

/** Connects Solflare/Phantom only to read the public address. Never asks to sign. */
export function WalletButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function connect() {
    const p = provider();
    if (!p) {
      setError("No Solana wallet found");
      return;
    }
    try {
      const r = await p.connect();
      router.push(`/wallet/${r.publicKey.toString()}`);
    } catch {
      setError("Connection cancelled");
    }
  }
  return (
    <div className="flex items-center gap-2">
      {error && <span className="hidden sm:inline text-xs text-ink-3">{error}</span>}
      <button
        onClick={connect}
        className="text-sm rounded-md bg-accent text-black font-medium px-3 py-1.5 hover:opacity-90 whitespace-nowrap"
      >
        Connect<span className="hidden sm:inline"> wallet</span>
      </button>
    </div>
  );
}
