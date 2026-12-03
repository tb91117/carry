import { getCarry } from "@/lib/carry";
import { errorResponse, json } from "@/lib/http";

export async function GET(_req: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  try {
    const s = await getCarry();
    const asset = s.assets.find((a) => a.symbol === symbol);
    if (!asset) return json({ error: "unknown market" }, { status: 404 });
    return json({ generatedAt: s.generatedAt, coingeckoPlan: s.coingeckoPlan, asset });
  } catch (e) {
    return errorResponse(e);
  }
}
