import { JupiterError, quoteUsdcToMint, type JupiterLane } from "../jupiter.ts";
import { BUSY_QUOTE, releaseDeskQuote } from "./busy.ts";
import type { RegistryLeg, RegistryTicker } from "../registry/load.ts";
import { mapPool } from "../pool.ts";
import { decimalsForQuote, fetchOnChainMintDecimals } from "../solana-mints.ts";
import { cachedScaledUi } from "../scaled-ui.ts";
import { summarizeLiquid, uiAtoms, type LiquidFill, type LiquidParty } from "./math.ts";
import { rankExecutableFills, crossIssuerSpreadBps, type FillInput, type FillRow } from "./rank.ts";

export type ExecutedLeg = {
  issuer: string;
  issuerLabel: string;
  coinId: string;
  mint: string | null;
  row: FillRow;
  quoteResponse?: Record<string, unknown>;
};

function jsonRow(row: FillRow) {
  if (!row.ok) {
    const marked = row.error === "NO_ROUTE" || row.error === "MISSING_ONCHAIN_MINT";
    return marked
      ? { ok: false as const, id: row.id, error: row.error, status: row.error }
      : { ok: false as const, id: row.id, error: row.error };
  }
  return {
    ok: true as const,
    id: row.id,
    outAmount: row.outAmount.toString(),
    decimals: row.decimals,
    effectivePriceMicroUsd: row.effectivePriceMicroUsd.toString(),
    spreadVsBestBps: row.spreadVsBestBps.toString(),
    spreadVsReferenceBps: row.spreadVsReferenceBps === null ? null : row.spreadVsReferenceBps.toString(),
    priceImpactPct: row.priceImpactPct,
    impact: row.impact,
    savingsMicroUsd: row.savingsMicroUsd.toString(),
    best: row.best,
  };
}

function partyJson(party: LiquidParty | null) {
  if (!party) return null;
  return {
    issuer: party.issuer,
    issuerLabel: party.issuerLabel,
    effectivePriceMicroUsd: party.effectiveMicroUsd.toString(),
    referenceMicroUsd: party.referenceMicroUsd === null ? null : party.referenceMicroUsd.toString(),
  };
}

export async function executeTicker(ticker: RegistryTicker, usdcAtoms: bigint, keepQuote: boolean, lane: JupiterLane = "interactive") {
  try {
    await fetchOnChainMintDecimals(ticker.legs.map((leg) => leg.mint));
  } catch {
    // quoteLeg records MISSING_ONCHAIN_MINT per issuer. No CoinGecko decimal is used.
  }
  const quoted = await Promise.all(ticker.legs.map(async (leg) => quoteLeg(leg, usdcAtoms, lane)));
  const ranked = rankExecutableFills(quoted.map((item) => item.input));
  const byId = new Map(quoted.map((item) => [item.input.id, item]));
  const liquidRows: LiquidFill[] = [];
  for (const row of ranked) {
    if (!row.ok) continue;
    const source = byId.get(row.id);
    if (!source?.input.ok) continue;
    liquidRows.push({
      impact: row.impact,
      effectiveMicroUsd: row.effectivePriceMicroUsd,
      outAmount: row.outAmount,
      decimals: row.decimals,
      priceImpactPct: row.priceImpactPct,
      issuer: source.issuer,
      issuerLabel: source.issuerLabel,
      referenceMicroUsd: source.input.referenceMicroUsd,
    });
  }
  const liquid = summarizeLiquid(liquidRows);
  const quote = {
    symbol: ticker.symbol,
    name: ticker.name,
    spentMicroUsd: usdcAtoms.toString(),
    quotedAt: new Date().toISOString(),
    spreadBps: (() => {
      const spread = crossIssuerSpreadBps(ranked);
      return spread === null ? null : spread.toString();
    })(),
    liquidSpreadBps: liquid.liquidSpreadBps === null ? null : liquid.liquidSpreadBps.toString(),
    liquidSavingsMicroUsd: liquid.liquidSavingsMicroUsd === null ? null : liquid.liquidSavingsMicroUsd.toString(),
    bestLiquid: partyJson(liquid.bestLiquid),
    worstLiquid: partyJson(liquid.worstLiquid),
    worstTrap: liquid.worstTrap ? {
      issuer: liquid.worstTrap.issuer,
      issuerLabel: liquid.worstTrap.issuerLabel,
      effectivePriceMicroUsd: liquid.worstTrap.effectiveMicroUsd.toString(),
      priceImpactPct: liquid.worstTrap.priceImpactPct,
    } : null,
    legs: ranked.map((row) => {
      const source = byId.get(row.id);
      return {
        ...jsonRow(row),
        issuer: source?.issuer ?? row.id,
        issuerLabel: source?.issuerLabel ?? row.id,
        coinId: source?.coinId ?? row.id,
        mint: source?.mint ?? null,
        ...(keepQuote && source?.quoteResponse ? { quoteResponse: source.quoteResponse } : {}),
      };
    }),
  };
  if (lane === "interactive") {
    const released = releaseDeskQuote(quote);
    if (!("symbol" in released)) throw new JupiterError(BUSY_QUOTE);
  }
  return quote;
}

async function quoteLeg(leg: RegistryLeg, usdcAtoms: bigint, lane: JupiterLane): Promise<{
  input: FillInput;
  issuer: string;
  issuerLabel: string;
  coinId: string;
  mint: string;
  quoteResponse?: Record<string, unknown>;
}> {
  const id = `${leg.issuer}:${leg.coinId}`;
  const missed = {
    input: { ok: false as const, id, error: "MISSING_ONCHAIN_MINT" },
    issuer: leg.issuer,
    issuerLabel: leg.issuerLabel,
    coinId: leg.coinId,
    mint: leg.mint,
  };
  let decimals: number;
  try {
    decimals = decimalsForQuote((await fetchOnChainMintDecimals([leg.mint])).get(leg.mint));
  } catch {
    return missed;
  }
  try {
    const quote = await quoteUsdcToMint(leg.mint, usdcAtoms, lane);
    return {
      input: {
        ok: true,
        id,
        outAmount: uiAtoms(quote.outAmount, cachedScaledUi(leg.mint)),
        decimals,
        spentMicroUsd: usdcAtoms,
        referenceMicroUsd: leg.referenceMicroUsd,
        priceImpactPct: quote.priceImpactPct,
      },
      issuer: leg.issuer,
      issuerLabel: leg.issuerLabel,
      coinId: leg.coinId,
      mint: leg.mint,
      quoteResponse: quote.quoteResponse,
    };
  } catch (error) {
    const noRoute = error instanceof JupiterError && error.status === "NO_ROUTE";
    const message = noRoute ? "NO_ROUTE" : error instanceof Error ? error.message : "Jupiter request failed";
    return {
      input: { ok: false, id, error: message.slice(0, 180) },
      issuer: leg.issuer,
      issuerLabel: leg.issuerLabel,
      coinId: leg.coinId,
      mint: leg.mint,
    };
  }
}

export async function executeMany(
  tickers: RegistryTicker[],
  usdcAtoms: bigint,
  onRow?: (row: Awaited<ReturnType<typeof executeTicker>>) => void,
) {
  return mapPool(tickers, 4, async (ticker) => {
    const row = await executeTicker(ticker, usdcAtoms, false, "scan");
    onRow?.(row);
    return row;
  });
}
