import { errorResponse, isSolanaAddress, json } from "@/lib/http";
import { getWalletFunding } from "@/lib/wallet";

export async function GET(_req: Request, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return json({ error: "not a Solana address" }, { status: 400 });
  try {
    return json(await getWalletFunding(address));
  } catch (e) {
    return errorResponse(e);
  }
}
