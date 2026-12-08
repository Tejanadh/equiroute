export type IssuerKind = "xstocks" | "ondo" | "backpack" | "prestocks";

export const ISSUER_LABEL: Record<IssuerKind, string> = {
  xstocks: "xStocks",
  ondo: "Ondo",
  backpack: "Backpack",
  prestocks: "PreStocks",
};

export type ClassifiedCoin = {
  coinId: string;
  issuer: IssuerKind;
  ticker: string;
  name: string;
  symbol: string;
};

export function classifyToken(name: string, symbol: string): { issuer: IssuerKind; ticker: string } | null {
  if (/wrapped/i.test(name)) return null;
  const sym = symbol.toUpperCase();
  if (/xstock/i.test(name) && sym.endsWith("X") && sym.length > 1) {
    return { issuer: "xstocks", ticker: sym.slice(0, -1) };
  }
  if (/ondo/i.test(name) && sym.endsWith("ON") && sym.length > 2) {
    return { issuer: "ondo", ticker: sym.slice(0, -2) };
  }
  if (/backpack/i.test(name) && sym.length > 0) return { issuer: "backpack", ticker: sym };
  if (/prestock/i.test(name) && sym.length > 0) return { issuer: "prestocks", ticker: sym };
  return null;
}

export function groupByTicker(coins: ClassifiedCoin[]): ClassifiedCoin[][] {
  const groups = new Map<string, ClassifiedCoin[]>();
  for (const coin of coins) {
    const bucket = groups.get(coin.ticker) ?? [];
    if (!bucket.some((row) => row.issuer === coin.issuer)) bucket.push(coin);
    groups.set(coin.ticker, bucket);
  }
  return [...groups.values()].filter((group) => new Set(group.map((row) => row.issuer)).size >= 2);
}
