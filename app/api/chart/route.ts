import { coinGeckoGet } from "@/lib/coingecko/client";
import { chartDays, parseTokenizedPrices, rwaIdForSymbol, summarizeChart, type ChartPoint } from "@/lib/coingecko/rwa";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TTL_MS = 10 * 60 * 1000;
let listCache: { at: number; body: unknown } | null = null;
type ChartHit = { at: number; rwaId: string; days: "1" | "7" | "30"; prices: ChartPoint[]; changePct: number; high: number; low: number };
const chartCache = new Map<string, ChartHit>();

async function rwaList(): Promise<unknown> {
  if (listCache && Date.now() - listCache.at < TTL_MS) return listCache.body;
  const body = await coinGeckoGet("/rwas/list");
  listCache = { at: Date.now(), body };
  return body;
}

function payload(ticker: string, hit: ChartHit, cached: boolean) {
  return {
    ok: true as const,
    ticker,
    rwaId: hit.rwaId,
    days: hit.days,
    points: hit.prices,
    prices: hit.prices,
    changePct: hit.changePct,
    high: hit.high,
    low: hit.low,
    cached,
  };
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const ticker = url.searchParams.get("ticker")?.trim().toUpperCase() ?? "";
  if (!/^[A-Z][A-Z0-9.]{0,11}$/.test(ticker)) {
    return NextResponse.json({ ok: false, error: "Ticker is missing." }, { status: 400 });
  }
  const days = chartDays(url.searchParams.get("days"));
  if (!days) return NextResponse.json({ ok: false, error: "days must be 1, 7, or 30." }, { status: 400 });
  const key = `${ticker}:${days}`;
  const hit = chartCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return NextResponse.json(payload(ticker, hit, true));
  try {
    const rwaId = rwaIdForSymbol(await rwaList(), ticker);
    if (!rwaId) return NextResponse.json({ ok: false, error: "No CoinGecko RWA for this ticker." }, { status: 404 });
    const prices = parseTokenizedPrices(await coinGeckoGet(`/rwas/${encodeURIComponent(rwaId)}/market_chart`, {
      vs_currency: "usd",
      days,
    }));
    const summary = summarizeChart(prices);
    const fresh: ChartHit = { at: Date.now(), rwaId, days, prices, ...summary };
    chartCache.set(key, fresh);
    return NextResponse.json(payload(ticker, fresh, false));
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "Chart failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
