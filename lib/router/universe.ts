export type IssuerId = "xstocks" | "ondo";

export const ISSUER_LABEL: Record<IssuerId, string> = {
  xstocks: "xStocks",
  ondo: "Ondo",
};

export type UniverseLeg = {
  issuer: IssuerId;
  coinId: string;
};

export type Underlying = {
  symbol: string;
  name: string;
  legs: readonly UniverseLeg[];
};

/**
 * CoinGecko ids only. Mints, decimals, and prices are read live from Pro.
 * Ids checked against CoinGecko on 2026-12-07.
 */
export const UNIVERSE: readonly Underlying[] = [
  { symbol: "NVDA", name: "NVIDIA", legs: [
    { issuer: "xstocks", coinId: "nvidia-xstock" },
    { issuer: "ondo", coinId: "nvidia-ondo-tokenized-stock" },
  ]},
  { symbol: "TSLA", name: "Tesla", legs: [
    { issuer: "xstocks", coinId: "tesla-xstock" },
    { issuer: "ondo", coinId: "tesla-ondo-tokenized-stock" },
  ]},
  { symbol: "AAPL", name: "Apple", legs: [
    { issuer: "xstocks", coinId: "apple-xstock" },
    { issuer: "ondo", coinId: "apple-ondo-tokenized-stock" },
  ]},
  { symbol: "GOOGL", name: "Alphabet Class A", legs: [
    { issuer: "xstocks", coinId: "alphabet-xstock" },
    { issuer: "ondo", coinId: "alphabet-class-a-ondo-tokenized-stock" },
  ]},
  { symbol: "MSFT", name: "Microsoft", legs: [
    { issuer: "xstocks", coinId: "microsoft-xstock" },
    { issuer: "ondo", coinId: "microsoft-ondo-tokenized-stock" },
  ]},
  { symbol: "AMZN", name: "Amazon", legs: [
    { issuer: "xstocks", coinId: "amazon-xstock" },
    { issuer: "ondo", coinId: "amazon-ondo-tokenized-stock" },
  ]},
  { symbol: "META", name: "Meta Platforms", legs: [
    { issuer: "xstocks", coinId: "meta-xstock" },
    { issuer: "ondo", coinId: "meta-platforms-ondo-tokenized-stock" },
  ]},
  { symbol: "CRCL", name: "Circle", legs: [
    { issuer: "xstocks", coinId: "circle-xstock" },
    { issuer: "ondo", coinId: "circle-internet-group-ondo-tokenized-stock" },
  ]},
  { symbol: "COIN", name: "Coinbase", legs: [
    { issuer: "xstocks", coinId: "coinbase-xstock" },
    { issuer: "ondo", coinId: "coinbase-ondo-tokenized-stock" },
  ]},
  { symbol: "MSTR", name: "MicroStrategy", legs: [
    { issuer: "xstocks", coinId: "microstrategy-xstock" },
    { issuer: "ondo", coinId: "microstrategy-ondo-tokenized-stock" },
  ]},
  { symbol: "SPY", name: "S&P 500 ETF", legs: [
    { issuer: "xstocks", coinId: "sp500-xstock" },
    { issuer: "ondo", coinId: "spdr-s-p-500-etf-ondo-tokenized-etf" },
  ]},
  { symbol: "QQQ", name: "Nasdaq 100 ETF", legs: [
    { issuer: "xstocks", coinId: "nasdaq-xstock" },
    { issuer: "ondo", coinId: "invesco-qqq-etf-ondo-tokenized-etf" },
  ]},
];

export function findUnderlying(symbol: string): Underlying | undefined {
  const needle = symbol.trim().toUpperCase();
  return UNIVERSE.find((row) => row.symbol === needle);
}
