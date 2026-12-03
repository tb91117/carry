import { connection } from "next/server";
import { getCarry } from "@/lib/carry";
import { errorResponse, json } from "@/lib/http";

/** Carry table for all Phoenix markets (funding history omitted; see /api/asset/[symbol]). */
export async function GET() {
  await connection();
  try {
    const s = await getCarry();
    return json({
      ...s,
      assets: s.assets.map((a) => ({ ...a, phoenix: { ...a.phoenix, history: [] } })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
