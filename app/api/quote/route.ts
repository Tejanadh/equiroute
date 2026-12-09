import { NextResponse } from "next/server";
import { fetchCoin } from "@/lib/coingecko/client";
import { parseSolanaListing, usdToMicro } from "@/lib/coingecko/parse";
import { fetchOnChainMintDecimals } from "@/lib/solana-mints";
import { executeTicker } from "@/lib/router/execute";
import { MathInputError, parseUsdToMicro } from "@/lib/router/math";
import { ISSUER_LABEL, findUnderlying } from "@/lib/router/universe";
import type { RegistryTicker } from "@/lib/registry/load";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const underlying = findUnderlying(url.searchParams.get("symbol") ?? "");
  if (!underlying) return NextResponse.json({ ok: false, error: "Unknown underlying." }, { status: 400 });
  let spent: bigint;
  try {
    spent = parseUsdToMicro(url.searchParams.get("budgetUsd") ?? "");
  } catch (error) {
    const message = error instanceof MathInputError
      ? "Budget must be a USD amount greater than zero, with at most 6 decimal places."
      : "Budget is invalid.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }

  const ready: RegistryTicker["legs"] = [];
  const failures: Array<{ ok: false; id: string; issuer: string; issuerLabel: string; coinId: string; mint: null; error: string }> = [];
  await Promise.all(underlying.legs.map(async (leg) => {
    const issuerLabel = ISSUER_LABEL[leg.issuer];
    try {
      const listing = parseSolanaListing(await fetchCoin(leg.coinId));
      ready.push({
        issuer: leg.issuer,
        issuerLabel,
        coinId: leg.coinId,
        mint: listing.mint,
        decimals: null,
        tokenSymbol: listing.tokenSymbol,
        tokenName: listing.tokenName,
        referenceMicroUsd: usdToMicro(listing.priceUsd),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "CoinGecko request failed";
      failures.push({
        ok: false,
        id: leg.coinId,
        issuer: leg.issuer,
        issuerLabel,
        coinId: leg.coinId,
        mint: null,
        error: message.slice(0, 180),
      });
    }
  }));

  try {
    const chain = await fetchOnChainMintDecimals(ready.map((leg) => leg.mint));
    for (const leg of ready) leg.decimals = chain.get(leg.mint) ?? null;
  } catch {
    for (const leg of ready) leg.decimals = null;
  }

  try {
    const quoted = await executeTicker({ symbol: underlying.symbol, name: underlying.name, legs: ready }, spent, true);
    return NextResponse.json({ ok: true, ...quoted, legs: [...quoted.legs, ...failures] });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "Route failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
