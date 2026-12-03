import { WalletLookup } from "@/components/WalletFundingView";

export default function WalletIndex() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">What is funding costing you?</h1>
      <p className="text-ink-2 mt-2">
        Connect your wallet or paste any Solana address that trades on Phoenix. Carry reads the public funding history:
        what you actually paid or received each hour, what your open positions cost per day now, and whether a hedge on
        another venue would turn that cost into income. Read-only: nothing to sign.
      </p>
      <WalletLookup />
    </div>
  );
}
