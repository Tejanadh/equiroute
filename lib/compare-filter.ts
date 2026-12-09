export type PricedRoute = {
  issuer: string;
  ticker: string;
  mint: string;
  outAmount: number;
  effectivePrice: number;
  multiplier?: number;
};

export type DroppedRoute = { issuer: string; reason: string };

const BAND = 0.03;

export function median(values: readonly number[]): number | null {
  const sorted = values.filter((value) => Number.isFinite(value) && value > 0).slice().sort((a, b) => a - b);
  const count = sorted.length;
  if (count === 0) return null;
  const mid = Math.floor(count / 2);
  if (count % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left === undefined || right === undefined) return null;
  return (left + right) / 2;
}

export function offByMoreThan3Percent(price: number, anchor: number): boolean {
  if (!Number.isFinite(price) || !Number.isFinite(anchor) || anchor <= 0) return true;
  return Math.abs(price - anchor) / anchor > BAND;
}

/**
 * Keep routes within 3% of the median fill and within 3% of the reference.
 * Two prices sit on either side of their own median, so the median band applies
 * only once there are at least three routes. A missing reference skips only the reference check.
 */
export function filterRoutes(routes: readonly PricedRoute[], reference: number | null): { kept: PricedRoute[]; dropped: DroppedRoute[] } {
  const useMedian = routes.length >= 3;
  const mid = useMedian ? median(routes.map((route) => route.effectivePrice)) : null;
  const kept: PricedRoute[] = [];
  const dropped: DroppedRoute[] = [];
  for (const route of routes) {
    const reasons: string[] = [];
    if (useMedian && (mid === null || offByMoreThan3Percent(route.effectivePrice, mid))) {
      reasons.push("more than 3% off the median route");
    }
    if (reference !== null && offByMoreThan3Percent(route.effectivePrice, reference)) {
      reasons.push("more than 3% off the CoinGecko reference");
    }
    if (reasons.length > 0) dropped.push({ issuer: route.issuer, reason: reasons.join("; ") });
    else kept.push(route);
  }
  kept.sort((a, b) => a.effectivePrice - b.effectivePrice || a.issuer.localeCompare(b.issuer));
  return { kept, dropped };
}

/** Dollar gap versus the dearest surviving fill, times shares bought on the best route. */
export function savingsUsd(best: PricedRoute, worst: PricedRoute): number {
  return (worst.effectivePrice - best.effectivePrice) * best.outAmount;
}
