import { Suspense } from "react";
import { AssetView } from "@/components/AssetView";
import { Skeleton } from "@/components/ui";

async function AssetRoute({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return <AssetView symbol={decodeURIComponent(symbol)} />;
}

export default function AssetPage({ params }: { params: Promise<{ symbol: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8">
          <Skeleton className="h-64" />
        </div>
      }
    >
      <AssetRoute params={params} />
    </Suspense>
  );
}
