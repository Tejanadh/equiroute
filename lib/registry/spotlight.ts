/** Liquid names first. Absent tickers are skipped. Jupiter calls stay at or under the cap. */
export const SPOTLIGHT_SYMBOLS = [
  "NVDA", "TSLA", "AAPL", "SPY", "QQQ", "MSFT", "AMZN", "GOOGL", "META", "COIN", "MSTR", "AMD",
] as const;

export const MAX_SCANNER_JUPITER_CALLS = 25;

export function selectSpotlight<T extends { symbol: string; legs: readonly unknown[] }>(tickers: readonly T[]): T[] {
  const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol.toUpperCase(), ticker]));
  const picked: T[] = [];
  let calls = 0;
  for (const symbol of SPOTLIGHT_SYMBOLS) {
    const ticker = bySymbol.get(symbol);
    if (!ticker) continue;
    if (calls + ticker.legs.length > MAX_SCANNER_JUPITER_CALLS) continue;
    calls += ticker.legs.length;
    picked.push(ticker);
  }
  return picked;
}
