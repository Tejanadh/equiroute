import type { PublicLeg, PublicQuote } from "@/lib/router/public";

export function liquidLegs(quote: PublicQuote): PublicLeg[] {
  return quote.legs
    .filter((leg) => leg.ok && leg.impact !== "HIGH_IMPACT" && !!leg.effectivePriceMicroUsd)
    .slice()
    .sort((left, right) => {
      const a = BigInt(left.effectivePriceMicroUsd ?? "0");
      const b = BigInt(right.effectivePriceMicroUsd ?? "0");
      if (a < b) return -1;
      if (a > b) return 1;
      return left.issuer.localeCompare(right.issuer);
    });
}

export function bestExecutable(quote: PublicQuote): PublicLeg | undefined {
  return quote.legs.find((leg) => leg.ok && leg.issuer === quote.bestLiquid?.issuer && leg.quoteResponse);
}

/** Second-cheapest impact-ok issuer. Missing when only one liquid route exists. */
export function nextLiquidLeg(quote: PublicQuote): PublicLeg | undefined {
  const best = quote.bestLiquid?.issuer;
  return liquidLegs(quote).find((leg) => leg.issuer !== best);
}
