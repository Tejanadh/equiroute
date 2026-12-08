export type PricePrint = { t: number; usd: number };
export type PriceCandle = { t: number; open: number; high: number; low: number; close: number };

/** 1D prints are 5 minutes apart. 7D and 30D prints are hourly. */
export function candleWindow(days: "1" | "7" | "30"): { ms: number; label: string } {
  if (days === "1") return { ms: 5 * 60 * 1000, label: "5m" };
  if (days === "7") return { ms: 60 * 60 * 1000, label: "1h" };
  return { ms: 4 * 60 * 60 * 1000, label: "4h" };
}

/** Open, high, low, and close from the real prints inside each bucket. */
export function candlesFromPrices(points: readonly PricePrint[], bucketMs: number): PriceCandle[] {
  if (!Number.isFinite(bucketMs) || bucketMs <= 0) throw new Error("Candle bucket is missing");
  const sorted = points.filter((point) => point.usd > 0 && Number.isFinite(point.t)).slice().sort((a, b) => a.t - b.t);
  const groups = new Map<number, PricePrint[]>();
  for (const point of sorted) {
    const bucket = Math.floor(point.t / bucketMs) * bucketMs;
    const rows = groups.get(bucket);
    if (rows) rows.push(point);
    else groups.set(bucket, [point]);
  }
  const candles: PriceCandle[] = [];
  let previousClose: number | null = null;
  for (const [t, rows] of groups) {
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (!first || !last) continue;
    let open = first.usd;
    const close = last.usd;
    let high = first.usd;
    let low = first.usd;
    for (const row of rows) {
      if (row.usd > high) high = row.usd;
      if (row.usd < low) low = row.usd;
    }
    if (rows.length === 1 && previousClose !== null) {
      open = previousClose;
      if (open > high) high = open;
      if (open < low) low = open;
    }
    candles.push({ t, open, high, low, close });
    previousClose = close;
  }
  return candles;
}
