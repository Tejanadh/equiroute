import { CoinGeckoError, pingCoinGecko } from "@/lib/coingecko/client";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const geckoSays = await pingCoinGecko();
    return NextResponse.json({ ok: true, geckoSays });
  } catch (error) {
    const message = error instanceof CoinGeckoError ? error.message : "CoinGecko ping failed";
    const status = error instanceof CoinGeckoError && error.status >= 400 ? error.status : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
