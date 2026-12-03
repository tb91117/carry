import { Suspense } from "react";
import { WalletFundingView } from "@/components/WalletFundingView";
import { Skeleton } from "@/components/ui";

async function WalletRoute({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  return <WalletFundingView address={address} />;
}

export default function WalletPage({ params }: { params: Promise<{ address: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8">
          <Skeleton className="h-64" />
        </div>
      }
    >
      <WalletRoute params={params} />
    </Suspense>
  );
}
