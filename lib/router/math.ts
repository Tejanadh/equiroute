/** Integer USD math. 1 USD = 1_000_000 micro-USD. */

export const MICRO_USD = 1_000_000n;
export const BPS_SCALE = 10_000n;

export class MathInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MathInputError";
  }
}

function assertDecimals(decimals: number): void {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new MathInputError("decimals out of range");
  }
}

function assertNonNegative(name: string, value: bigint): void {
  if (value < 0n) throw new MathInputError(`${name} must be >= 0`);
}

function assertPositive(name: string, value: bigint): void {
  if (value <= 0n) throw new MathInputError(`${name} must be > 0`);
}

/** Parse a USD decimal string into micro-USD. At most 6 fractional digits. */
export function parseUsdToMicro(input: string): bigint {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(trimmed)) {
    throw new MathInputError("usd amount must be a positive decimal with at most 6 places");
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (whole === undefined) throw new MathInputError("usd amount is empty");
  const fracPadded = (frac + "000000").slice(0, 6);
  const micro = BigInt(whole) * MICRO_USD + BigInt(fracPadded);
  if (micro <= 0n) throw new MathInputError("usd amount must be > 0");
  return micro;
}

/** Cost in micro-USD of `atoms` at a per-whole-token micro-USD price. */
export function notionalMicroUsd(atoms: bigint, decimals: number, priceMicroUsd: bigint): bigint {
  assertDecimals(decimals);
  assertNonNegative("atoms", atoms);
  assertNonNegative("priceMicroUsd", priceMicroUsd);
  const scale = 10n ** BigInt(decimals);
  return (atoms * priceMicroUsd) / scale;
}

/** Atomic tokens bought by a micro-USD budget. Truncates toward zero. */
export function atomsForBudget(budgetMicroUsd: bigint, decimals: number, priceMicroUsd: bigint): bigint {
  assertDecimals(decimals);
  assertNonNegative("budgetMicroUsd", budgetMicroUsd);
  assertPositive("priceMicroUsd", priceMicroUsd);
  const scale = 10n ** BigInt(decimals);
  return (budgetMicroUsd * scale) / priceMicroUsd;
}

/** Micro-USD per whole token paid for a fill. */
export function effectivePriceMicroUsd(spentMicroUsd: bigint, atomsFilled: bigint, decimals: number): bigint {
  assertDecimals(decimals);
  assertNonNegative("spentMicroUsd", spentMicroUsd);
  assertPositive("atomsFilled", atomsFilled);
  const scale = 10n ** BigInt(decimals);
  return (spentMicroUsd * scale) / atomsFilled;
}

/**
 * Spread of the expensive leg over the cheap leg, in basis points.
 * Truncates toward zero.
 */
export function spreadBps(cheapMicroUsd: bigint, expensiveMicroUsd: bigint): bigint {
  assertPositive("cheapMicroUsd", cheapMicroUsd);
  assertNonNegative("expensiveMicroUsd", expensiveMicroUsd);
  if (expensiveMicroUsd < cheapMicroUsd) {
    throw new MathInputError("expensive price is below the cheap price");
  }
  return ((expensiveMicroUsd - cheapMicroUsd) * BPS_SCALE) / cheapMicroUsd;
}

/** Extra micro-USD to buy `wholeTokens` at the higher price. */
export function savingsMicroUsd(cheapMicroUsd: bigint, otherMicroUsd: bigint, wholeTokens: bigint): bigint {
  assertNonNegative("cheapMicroUsd", cheapMicroUsd);
  assertNonNegative("otherMicroUsd", otherMicroUsd);
  assertNonNegative("wholeTokens", wholeTokens);
  if (otherMicroUsd < cheapMicroUsd) {
    throw new MathInputError("other price is below the cheap price");
  }
  return (otherMicroUsd - cheapMicroUsd) * wholeTokens;
}

/** Jupiter `priceImpactPct` is a ratio. "0.02" is 2%. Above 2% is HIGH_IMPACT. */
export function impactFlag(priceImpactPct: string): "OK" | "HIGH_IMPACT" {
  const trimmed = priceImpactPct.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) throw new MathInputError("price impact is not a decimal ratio");
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole, frac = ""] = unsigned.split(".");
  if (whole === undefined) throw new MathInputError("price impact is not a decimal ratio");
  const scaled = BigInt(whole) * 1_000_000n + BigInt((frac + "000000").slice(0, 6));
  if (negative) return "OK";
  return scaled > 20_000n ? "HIGH_IMPACT" : "OK";
}

/** A fill more than 500 bps above the CoinGecko reference is a trap. No reference is not. */
export const REFERENCE_TRAP_BPS = 500n;

export function impactWithReference(
  priceImpact: "OK" | "HIGH_IMPACT",
  spreadVsReferenceBps: bigint | null,
): "OK" | "HIGH_IMPACT" {
  if (priceImpact === "HIGH_IMPACT") return "HIGH_IMPACT";
  if (spreadVsReferenceBps !== null && spreadVsReferenceBps > REFERENCE_TRAP_BPS) return "HIGH_IMPACT";
  return "OK";
}

/** 12 decimal places of a Token-2022 scaled-UI multiplier. 1x is `UI_SCALE`. */
export const UI_SCALE = 1_000_000_000_000n;

/** Chain multiplier as an integer. Missing or non-positive values stay at 1x. */
export function multiplierToScale(multiplier: number): bigint {
  if (!Number.isFinite(multiplier) || multiplier <= 0) return UI_SCALE;
  const scaled = Math.round(multiplier * 1e12);
  if (!Number.isSafeInteger(scaled) || scaled <= 0) return UI_SCALE;
  return BigInt(scaled);
}

/**
 * Jupiter `outAmount` is raw atoms. Token-2022 wallets display atoms times the
 * scaled-UI multiplier, so ranking uses that amount.
 */
export function uiAtoms(outAmount: bigint, multiplier: number): bigint {
  assertPositive("outAmount", outAmount);
  const scaled = (outAmount * multiplierToScale(multiplier)) / UI_SCALE;
  if (scaled <= 0n) throw new MathInputError("scaled amount is zero");
  return scaled;
}

/** Share count scaled to 18 decimals so 8-decimal and 9-decimal mints compare. */
export function sharesRankKey(outAmount: bigint, decimals: number): bigint {
  assertDecimals(decimals);
  assertPositive("outAmount", outAmount);
  return outAmount * 10n ** BigInt(18 - decimals);
}

/** Signed bps of actual versus reference. Positive means the fill costs more. */
export function signedSpreadBps(referenceMicroUsd: bigint, actualMicroUsd: bigint): bigint {
  assertPositive("referenceMicroUsd", referenceMicroUsd);
  assertNonNegative("actualMicroUsd", actualMicroUsd);
  return ((actualMicroUsd - referenceMicroUsd) * BPS_SCALE) / referenceMicroUsd;
}

/**
 * Micro-USD value of the extra shares versus a worse fill, at this fill's
 * effective price. Both fills are the same USDC clip.
 */
export function savingsVersusWorstMicroUsd(
  outAmount: bigint,
  decimals: number,
  effectiveMicroUsd: bigint,
  worstOutAmount: bigint,
  worstDecimals: number,
): bigint {
  assertNonNegative("effectiveMicroUsd", effectiveMicroUsd);
  const mine = sharesRankKey(outAmount, decimals);
  const worst = sharesRankKey(worstOutAmount, worstDecimals);
  if (mine < worst) throw new MathInputError("fill delivers fewer shares than the worst fill");
  return ((mine - worst) * effectiveMicroUsd) / (10n ** 18n);
}

export type LiquidFill = {
  impact: "OK" | "HIGH_IMPACT";
  effectiveMicroUsd: bigint;
  outAmount: bigint;
  decimals: number;
  priceImpactPct: string;
  issuer: string;
  issuerLabel: string;
  referenceMicroUsd: bigint | null;
};

export type LiquidParty = {
  issuer: string;
  issuerLabel: string;
  effectiveMicroUsd: bigint;
  referenceMicroUsd: bigint | null;
};

export type LiquidSummary = {
  liquidSpreadBps: bigint | null;
  liquidSavingsMicroUsd: bigint | null;
  bestLiquid: LiquidParty | null;
  worstLiquid: LiquidParty | null;
  worstTrap: { issuer: string; issuerLabel: string; effectiveMicroUsd: bigint; priceImpactPct: string } | null;
};

function asParty(row: LiquidFill | null): LiquidParty | null {
  if (!row) return null;
  return {
    issuer: row.issuer,
    issuerLabel: row.issuerLabel,
    effectiveMicroUsd: row.effectiveMicroUsd,
    referenceMicroUsd: row.referenceMicroUsd,
  };
}

/** Cross-issuer spread and savings use impact-OK fills only. The dearest HIGH_IMPACT fill is the trap. */
export function summarizeLiquid(rows: readonly LiquidFill[]): LiquidSummary {
  const liquid = rows.filter((row) => row.impact === "OK");
  const traps = rows.filter((row) => row.impact === "HIGH_IMPACT");
  const byPrice = [...liquid].sort((a, b) => a.effectiveMicroUsd < b.effectiveMicroUsd ? -1 : a.effectiveMicroUsd > b.effectiveMicroUsd ? 1 : 0);
  const cheap = byPrice[0] ?? null;
  const rich = byPrice.length > 0 ? byPrice[byPrice.length - 1] ?? null : null;
  const byShares = [...liquid].sort((a, b) => {
    const left = sharesRankKey(a.outAmount, a.decimals);
    const right = sharesRankKey(b.outAmount, b.decimals);
    if (left === right) return 0;
    return left > right ? -1 : 1;
  });
  const best = byShares[0] ?? null;
  const worst = byShares.length > 1 ? byShares[byShares.length - 1] ?? null : null;
  let trap = traps[0] ?? null;
  for (const row of traps) if (trap && row.effectiveMicroUsd > trap.effectiveMicroUsd) trap = row;
  return {
    liquidSpreadBps: cheap && rich && liquid.length >= 2 ? spreadBps(cheap.effectiveMicroUsd, rich.effectiveMicroUsd) : null,
    liquidSavingsMicroUsd: best && worst
      ? savingsVersusWorstMicroUsd(best.outAmount, best.decimals, best.effectiveMicroUsd, worst.outAmount, worst.decimals)
      : null,
    bestLiquid: asParty(best),
    worstLiquid: asParty(worst),
    worstTrap: trap ? {
      issuer: trap.issuer,
      issuerLabel: trap.issuerLabel,
      effectiveMicroUsd: trap.effectiveMicroUsd,
      priceImpactPct: trap.priceImpactPct,
    } : null,
  };
}

/** Extra micro-USD to buy the same atomic share count at the higher price. */
export function savingsForAtoms(
  cheapMicroUsd: bigint,
  otherMicroUsd: bigint,
  atoms: bigint,
  decimals: number,
): bigint {
  const atCheap = notionalMicroUsd(atoms, decimals, cheapMicroUsd);
  const atOther = notionalMicroUsd(atoms, decimals, otherMicroUsd);
  if (atOther < atCheap) throw new MathInputError("other notional is below the cheap notional");
  return atOther - atCheap;
}
