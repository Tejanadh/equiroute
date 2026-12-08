import { parseSolanaListing, usdToMicro } from "../coingecko/parse.ts";
import {
  atomsForBudget,
  effectivePriceMicroUsd,
  savingsForAtoms,
  savingsMicroUsd,
  spreadBps,
} from "./math.ts";
import { ISSUER_LABEL, type IssuerId } from "./universe.ts";

export type QuoteLeg =
  | {
      ok: true;
      issuer: IssuerId;
      issuerLabel: string;
      coinId: string;
      tokenSymbol: string;
      tokenName: string;
      mint: string;
      decimals: number;
      priceMicroUsd: string;
      atoms: string;
      effectivePriceMicroUsd: string;
      spreadBps: string;
      savingsMicroUsd: string;
      perTokenSavingsMicroUsd: string;
      best: boolean;
    }
  | {
      ok: false;
      issuer: IssuerId;
      issuerLabel: string;
      coinId: string;
      error: string;
    };

export type QuoteResult = {
  ok: true;
  symbol: string;
  name: string;
  budgetMicroUsd: string;
  comparison: "ranked" | "single" | "none";
  legs: QuoteLeg[];
};

type RawLeg = { issuer: IssuerId; coinId: string; body?: unknown; error?: string };

type Priced = {
  issuer: IssuerId;
  coinId: string;
  tokenSymbol: string;
  tokenName: string;
  mint: string;
  decimals: number;
  priceMicroUsd: bigint;
};

function fail(issuer: IssuerId, coinId: string, error: string): QuoteLeg {
  return { ok: false, issuer, issuerLabel: ISSUER_LABEL[issuer], coinId, error };
}

function priceRaw(leg: RawLeg): Priced | QuoteLeg {
  if (leg.error) return fail(leg.issuer, leg.coinId, leg.error);
  try {
    const listing = parseSolanaListing(leg.body);
    return {
      issuer: leg.issuer,
      coinId: leg.coinId,
      tokenSymbol: listing.tokenSymbol,
      tokenName: listing.tokenName,
      mint: listing.mint,
      decimals: listing.decimals,
      priceMicroUsd: usdToMicro(listing.priceUsd),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "CoinGecko listing is unusable";
    return fail(leg.issuer, leg.coinId, message);
  }
}

function rankOne(leg: Priced, budget: bigint, bestPrice: bigint, isBest: boolean): QuoteLeg {
  const atoms = atomsForBudget(budget, leg.decimals, leg.priceMicroUsd);
  if (atoms <= 0n) return fail(leg.issuer, leg.coinId, "Budget buys zero atoms at the CoinGecko price.");
  const effective = effectivePriceMicroUsd(budget, atoms, leg.decimals);
  const spread = isBest ? 0n : spreadBps(bestPrice, leg.priceMicroUsd);
  const perToken = isBest ? 0n : savingsMicroUsd(bestPrice, leg.priceMicroUsd, 1n);
  const onBudget = isBest ? 0n : savingsForAtoms(bestPrice, leg.priceMicroUsd, atoms, leg.decimals);
  return {
    ok: true,
    issuer: leg.issuer,
    issuerLabel: ISSUER_LABEL[leg.issuer],
    coinId: leg.coinId,
    tokenSymbol: leg.tokenSymbol,
    tokenName: leg.tokenName,
    mint: leg.mint,
    decimals: leg.decimals,
    priceMicroUsd: leg.priceMicroUsd.toString(),
    atoms: atoms.toString(),
    effectivePriceMicroUsd: effective.toString(),
    spreadBps: spread.toString(),
    savingsMicroUsd: onBudget.toString(),
    perTokenSavingsMicroUsd: perToken.toString(),
    best: isBest,
  };
}

export function buildQuote(input: {
  symbol: string;
  name: string;
  budgetMicroUsd: bigint;
  legs: RawLeg[];
}): QuoteResult {
  const priced: Priced[] = [];
  const failed: QuoteLeg[] = [];
  for (const leg of input.legs) {
    const parsed = priceRaw(leg);
    if ("ok" in parsed) failed.push(parsed);
    else priced.push(parsed);
  }
  priced.sort((a, b) => {
    if (a.priceMicroUsd < b.priceMicroUsd) return -1;
    if (a.priceMicroUsd > b.priceMicroUsd) return 1;
    return a.issuer < b.issuer ? -1 : 1;
  });
  const best = priced[0];
  const ranked = best
    ? priced.map((leg) => rankOne(leg, input.budgetMicroUsd, best.priceMicroUsd, leg === best))
    : [];
  const comparison = ranked.length >= 2 ? "ranked" : ranked.length === 1 ? "single" : "none";
  return {
    ok: true,
    symbol: input.symbol,
    name: input.name,
    budgetMicroUsd: input.budgetMicroUsd.toString(),
    comparison,
    legs: [...ranked, ...failed],
  };
}
