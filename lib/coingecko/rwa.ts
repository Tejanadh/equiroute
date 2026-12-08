export type RwaListRow = { id: string; symbol: string; assetType: string };
export type ChartPoint = { t: number; usd: number };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

/** Prefer the stock row when a symbol also matches a leveraged ETF. */
export function rwaIdForSymbol(body: unknown, symbol: string): string | null {
  if (!Array.isArray(body)) return null;
  const needle = symbol.trim().toUpperCase();
  if (!needle) return null;
  const hits: RwaListRow[] = [];
  for (const row of body) {
    const record = asRecord(row);
    if (!record || typeof record.id !== "string" || typeof record.symbol !== "string") continue;
    if (record.symbol.toUpperCase() !== needle) continue;
    hits.push({
      id: record.id,
      symbol: record.symbol,
      assetType: typeof record.asset_type === "string" ? record.asset_type : "",
    });
  }
  const stock = hits.find((row) => row.assetType === "stock");
  return (stock ?? hits[0])?.id ?? null;
}

/** `tokenized_prices` is `[unixMs, usd]`. Fewer than two finite points is not a chart. */
export function parseTokenizedPrices(body: unknown): ChartPoint[] {
  const root = asRecord(body);
  const raw = root?.tokenized_prices;
  if (!Array.isArray(raw)) throw new Error("CoinGecko chart prices are missing");
  const points: ChartPoint[] = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const t = row[0];
    const usd = row[1];
    if (typeof t !== "number" || typeof usd !== "number" || !Number.isFinite(t) || !Number.isFinite(usd) || usd <= 0) continue;
    points.push({ t, usd });
  }
  if (points.length < 2) throw new Error("CoinGecko chart prices are missing");
  return points;
}

export function chartDays(raw: string | null): "1" | "7" | "30" | null {
  if (raw === null || raw.trim() === "") return "7";
  if (raw === "1" || raw === "7" || raw === "30") return raw;
  return null;
}

/** Last-vs-first change and the high/low of a real CoinGecko series. */
export function summarizeChart(points: readonly ChartPoint[]): { changePct: number; high: number; low: number } {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || first.usd <= 0) throw new Error("CoinGecko chart prices are missing");
  let high = first.usd;
  let low = first.usd;
  for (const point of points) {
    if (point.usd > high) high = point.usd;
    if (point.usd < low) low = point.usd;
  }
  return { changePct: ((last.usd - first.usd) / first.usd) * 100, high, low };
}
