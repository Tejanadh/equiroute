import { NextResponse } from "next/server";
import { loadSpotlightRegistry } from "@/lib/registry/load";
import { executeMany } from "@/lib/router/execute";
import { parseUsdToMicro } from "@/lib/router/math";

export const dynamic = "force-dynamic";

const SIZES = new Set(["1000", "5000", "10000"]);
const FRESH_MS = 60_000;
const STALE_MS = 10 * 60_000;

type ScanRow = { symbol: string; liquidSpreadBps: string | null };
type Catalog = Awaited<ReturnType<typeof loadSpotlightRegistry>>["catalog"];
type ScanBody = {
  ok: true;
  sizeUsd: string;
  quotedAt: string;
  stale: boolean;
  pending: boolean;
  tickers: ScanRow[];
  catalog: Catalog;
};
type Live = {
  opened: number;
  sizeUsd: string;
  quotedAt: string;
  tickers: ScanRow[];
  catalog: Catalog;
  pending: boolean;
};

const cache = new Map<string, { at: number; body: ScanBody }>();
const inflight = new Map<string, Promise<ScanBody>>();
const live = new Map<string, Live>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pack(state: Live): ScanBody {
  return {
    ok: true,
    sizeUsd: state.sizeUsd,
    quotedAt: state.quotedAt,
    stale: false,
    pending: state.pending,
    tickers: state.tickers,
    catalog: state.catalog,
  };
}

function liquidFirst(left: { symbol: string; liquidSpreadBps: string | null }, right: { symbol: string; liquidSpreadBps: string | null }) {
  const leftBps = left.liquidSpreadBps === null ? null : BigInt(left.liquidSpreadBps);
  const rightBps = right.liquidSpreadBps === null ? null : BigInt(right.liquidSpreadBps);
  if ((leftBps === null) !== (rightBps === null)) return leftBps === null ? 1 : -1;
  if (leftBps !== null && rightBps !== null && leftBps !== rightBps) return leftBps > rightBps ? -1 : 1;
  return left.symbol < right.symbol ? -1 : 1;
}

async function runScan(sizeUsd: string): Promise<ScanBody> {
  const state: Live = {
    opened: Date.now(),
    sizeUsd,
    quotedAt: new Date().toISOString(),
    tickers: [],
    catalog: [],
    pending: true,
  };
  live.set(sizeUsd, state);
  const loaded = await loadSpotlightRegistry();
  state.catalog = loaded.catalog;
  await executeMany(loaded.tickers, parseUsdToMicro(sizeUsd), (row) => {
    state.tickers = [...state.tickers, row].sort(liquidFirst);
    if (row.quotedAt) state.quotedAt = row.quotedAt;
  });
  state.pending = false;
  const body = pack(state);
  cache.set(sizeUsd, { at: Date.now(), body });
  return body;
}

function refresh(sizeUsd: string): Promise<ScanBody> {
  const existing = inflight.get(sizeUsd);
  if (existing) return existing;
  const job = runScan(sizeUsd).finally(() => inflight.delete(sizeUsd));
  inflight.set(sizeUsd, job);
  return job;
}

async function scan(sizeUsd: string, force: boolean): Promise<ScanBody> {
  const hit = cache.get(sizeUsd);
  const age = hit ? Date.now() - hit.at : Number.POSITIVE_INFINITY;
  if (hit && !force && age < FRESH_MS) return { ...hit.body, pending: false, stale: false };
  const job = refresh(sizeUsd);
  if (hit && !force && age < STALE_MS) return { ...hit.body, stale: true, pending: false };
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const part = live.get(sizeUsd);
    if (part && part.tickers.length > 0) return pack(part);
    if (part && part.tickers.length === 0 && hit) return { ...hit.body, pending: true, stale: true };
    if (part && part.catalog.length > 0 && Date.now() - part.opened > 700) return pack(part);
    await sleep(80);
  }
  const part = live.get(sizeUsd);
  if (part) return pack(part);
  return job;
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const sizeUsd = url.searchParams.get("sizeUsd") ?? "1000";
  if (!SIZES.has(sizeUsd)) {
    return NextResponse.json({ ok: false, error: "sizeUsd must be 1000, 5000, or 10000." }, { status: 400 });
  }
  try {
    return NextResponse.json(await scan(sizeUsd, url.searchParams.get("refresh") === "1"));
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "Scanner failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
