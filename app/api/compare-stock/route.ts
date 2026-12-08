import { filterRoutes, median, savingsUsd, type PricedRoute } from "@/lib/compare-filter";
import { quoteUsdcToMint } from "@/lib/jupiter";
import { REGISTRY, USDC_MINT, type IssuerMint } from "@/lib/registry";
import { effectivePriceMicroUsd, uiAtoms } from "@/lib/router/math";
import { cachedScaledUi } from "@/lib/scaled-ui";
import { fetchOnChainMintDecimals } from "@/lib/solana-mints";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type RequestBody = { symbol?: unknown; amountUsdc?: unknown };

function referenceUsd(issuers: readonly IssuerMint[]): number | null {
  const preferred = issuers.filter((issuer) => issuer.issuer !== "ondo" && issuer.referenceMicroUsd !== null);
  const pool = preferred.length > 0 ? preferred : issuers;
  const prices = pool.flatMap((issuer) => issuer.referenceMicroUsd === null ? [] : [Number(issuer.referenceMicroUsd) / 1_000_000]);
  return median(prices);
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return NextResponse.json({ ok: false, error: "JSON body is required." }, { status: 400 });
  }
  const symbol = typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  const amountUsdc = body.amountUsdc;
  if (!/^[A-Z][A-Z0-9.]{0,11}$/.test(symbol)) {
    return NextResponse.json({ ok: false, error: "Symbol is invalid." }, { status: 400 });
  }
  if (typeof amountUsdc !== "number" || !Number.isFinite(amountUsdc) || amountUsdc <= 0) {
    return NextResponse.json({ ok: false, error: "amountUsdc must be a positive number." }, { status: 400 });
  }
  const atoms = BigInt(Math.round(amountUsdc * 1_000_000));
  if (atoms <= 0n) return NextResponse.json({ ok: false, error: "amountUsdc is too small." }, { status: 400 });

  let issuers: IssuerMint[] | null;
  try {
    issuers = await REGISTRY(symbol);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "Registry failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
  if (!issuers) return NextResponse.json({ ok: false, error: "Unknown symbol." }, { status: 400 });

  const reference = referenceUsd(issuers);
  const failed: { issuer: string; reason: string }[] = [];
  const priced: PricedRoute[] = [];

  for (const issuer of issuers) {
    if (issuer.mint === USDC_MINT || issuer.decimals === null) {
      failed.push({ issuer: issuer.issuer, reason: issuer.decimals === null ? "missing on-chain mint" : "mint is USDC" });
      continue;
    }
    try {
      // quote-api.jup.ag/v6 is retired. Same quote: USDC in, this mint out, 6-decimal atoms, 50 bps.
      const quote = await quoteUsdcToMint(issuer.mint, atoms, "interactive");
      await fetchOnChainMintDecimals([issuer.mint]);
      const multiplier = cachedScaledUi(issuer.mint);
      const scaled = uiAtoms(quote.outAmount, multiplier);
      const outAmount = Number(scaled) / 10 ** issuer.decimals;
      const effectivePrice = Number(effectivePriceMicroUsd(atoms, scaled, issuer.decimals)) / 1_000_000;
      if (!Number.isFinite(outAmount) || outAmount <= 0 || !Number.isFinite(effectivePrice) || effectivePrice <= 0) {
        failed.push({ issuer: issuer.issuer, reason: "no route" });
        continue;
      }
      priced.push({
        issuer: issuer.issuer,
        ticker: issuer.ticker,
        mint: issuer.mint,
        outAmount,
        effectivePrice,
        multiplier,
      });
    } catch {
      failed.push({ issuer: issuer.issuer, reason: "no route" });
    }
  }

  const filtered = filterRoutes(priced, reference);
  const best = filtered.kept[0] ?? null;
  const worst = filtered.kept[filtered.kept.length - 1] ?? null;
  return NextResponse.json({
    symbol,
    amountUsdc,
    best: best && worst ? { ...best, savingsUsd: savingsUsd(best, worst) } : null,
    routes: filtered.kept,
    dropped: [...failed, ...filtered.dropped],
    reference: { source: "coingecko", price: reference },
  });
}
