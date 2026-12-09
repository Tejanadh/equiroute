export const BUSY_QUOTE = "Jupiter is busy. Try this quote again in a few seconds.";

/** A rate limit is not a real miss. NO_ROUTE and a missing mint stay ordinary failures. */
export function legIsBusy(error: string | undefined): boolean {
  if (!error) return false;
  const text = error.toLowerCase();
  return text.includes("jupiter is busy") || text.includes("rate limit") || text.includes("429");
}

type LegStatus = { ok: boolean; error?: string };

/** Drop the whole ranking when any issuer was busy. A partial fill must not become best. */
export function releaseDeskQuote<T extends { bestLiquid: unknown; legs: readonly LegStatus[] }>(
  quote: T,
): T | { ok: false; error: string } {
  if (quote.legs.some((leg) => !leg.ok && legIsBusy(leg.error))) {
    return { ok: false, error: BUSY_QUOTE };
  }
  return quote;
}

/** Refuse a swap whose sibling legs include a busy quote. */
export function rejectBusySwap(legs: unknown): string | null {
  if (!Array.isArray(legs)) return null;
  for (const leg of legs) {
    if (typeof leg !== "object" || leg === null) continue;
    const record = leg as { ok?: unknown; error?: unknown };
    const error = typeof record.error === "string" ? record.error : undefined;
    if (record.ok === false && legIsBusy(error)) return BUSY_QUOTE;
  }
  return null;
}
