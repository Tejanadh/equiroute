import "server-only";
import { INTERACTIVE_MAX_WAIT_MS, startLimit } from "./jupiter-budget.ts";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;
const QUOTE_URL = "https://api.jup.ag/swap/v1/quote";
const SWAP_URL = "https://api.jup.ag/swap/v1/swap";

export class JupiterError extends Error {
  readonly status: "NO_ROUTE" | "UPSTREAM";

  constructor(message: string, status: "NO_ROUTE" | "UPSTREAM" = "UPSTREAM") {
    super(message);
    this.name = "JupiterError";
    this.status = status;
  }
}

export type ParsedQuote = {
  outAmount: bigint;
  priceImpactPct: string;
  quoteResponse: Record<string, unknown>;
};

function headers(): Record<string, string> {
  const header: Record<string, string> = { accept: "application/json" };
  const key = process.env.JUPITER_API_KEY?.trim();
  if (key) header["x-api-key"] = key;
  return header;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function keyed(): boolean {
  return Boolean(process.env.JUPITER_API_KEY?.trim());
}

function resetEpochMs(reset: string | null): number | null {
  if (reset === null || !/^\d+$/.test(reset)) return null;
  const value = Number(reset);
  if (value > 1_000_000_000_000) return value;
  if (value > 1_000_000_000) return value * 1000;
  return Date.now() + value * 1000;
}

export type JupiterLane = "interactive" | "scan";

let blockedUntil = 0;
let pumping = false;
let scanInFlight = 0;
let interactiveInFlight = 0;
let scanSlots = 3;
const startedAt: number[] = [];

type Waiter = {
  url: string;
  init: RequestInit;
  lane: JupiterLane;
  enqueuedAt: number;
  resolve: (response: Response) => void;
  reject: (error: unknown) => void;
};

const waiters: Waiter[] = [];

function noteLimits(response: Response): void {
  const until = resetEpochMs(response.headers.get("x-ratelimit-reset"));
  const retryAfter = response.headers.get("retry-after");
  const retryMs = retryAfter !== null && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : null;
  if (response.status === 429) {
    scanSlots = 1;
    const pause = until ?? (retryMs === null ? Date.now() + 2_000 : Date.now() + retryMs);
    blockedUntil = Math.max(blockedUntil, Math.min(pause, Date.now() + 8_000));
    return;
  }
  const remaining = response.headers.get("x-ratelimit-remaining");
  if (remaining !== null && /^\d+$/.test(remaining)) {
    const left = Number(remaining);
    if (left <= 6) scanSlots = 1;
    else if (keyed() && left >= 12) scanSlots = 4;
    if (left <= 0 && until !== null) blockedUntil = Math.max(blockedUntil, until);
  }
}

function freshInit(init: RequestInit): RequestInit {
  return { ...init, signal: AbortSignal.timeout(12_000) };
}

function pruneWindow(now: number): void {
  const cutoff = now - 60_000;
  while (startedAt.length > 0 && (startedAt[0] ?? 0) < cutoff) startedAt.shift();
}

/** Milliseconds until this lane may start. Scan leaves a reserve for the desk. */
function waitForWindow(now: number, lane: JupiterLane): number {
  pruneWindow(now);
  if (startedAt.length < startLimit(lane, keyed())) return 0;
  return Math.max(0, (startedAt[0] ?? now) + 60_000 - now);
}

/** One Jupiter call, including a single 429 retry. */
async function runOnce(url: string, init: RequestInit): Promise<Response> {
  let response = await fetch(url, freshInit(init));
  noteLimits(response);
  if (response.status !== 429) return response;
  const again = Math.min(Math.max(blockedUntil - Date.now(), 1_000), 3_000);
  await sleep(again);
  response = await fetch(url, freshInit(init));
  noteLimits(response);
  return response;
}

function take(lane: JupiterLane): Waiter | undefined {
  const index = waiters.findIndex((item) => item.lane === lane);
  if (index < 0) return undefined;
  return waiters.splice(index, 1)[0];
}

function launch(waiter: Waiter): void {
  startedAt.push(Date.now());
  if (waiter.lane === "interactive") interactiveInFlight += 1;
  else scanInFlight += 1;
  void runOnce(waiter.url, waiter.init).then(waiter.resolve, waiter.reject).finally(() => {
    if (waiter.lane === "interactive") interactiveInFlight -= 1;
    else scanInFlight -= 1;
    void pump();
  });
}

function dropStaleInteractive(now: number): boolean {
  let dropped = false;
  for (let index = waiters.length - 1; index >= 0; index -= 1) {
    const waiter = waiters[index];
    if (!waiter || waiter.lane !== "interactive") continue;
    if (now - waiter.enqueuedAt < INTERACTIVE_MAX_WAIT_MS) continue;
    waiters.splice(index, 1);
    waiter.reject(new JupiterError("Jupiter is busy. Try this quote again in a few seconds."));
    dropped = true;
  }
  return dropped;
}

/** Interactive quotes start immediately. Scan uses a few slots inside the minute budget. */
async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      const now = Date.now();
      const blocked = blockedUntil > now;
      const interactiveWaiting = waiters.some((item) => item.lane === "interactive");
      const scanWaiting = waiters.some((item) => item.lane === "scan");
      const interactiveCap = keyed() ? 3 : 1;
      const scanCap = keyed() ? scanSlots : 1;
      const interactiveDelay = waitForWindow(now, "interactive");
      if (interactiveWaiting && !blocked && interactiveDelay === 0 && interactiveInFlight < interactiveCap) {
        const waiter = take("interactive");
        if (waiter) launch(waiter);
        continue;
      }
      if (interactiveWaiting && (blocked || interactiveDelay > 0) && dropStaleInteractive(now)) continue;
      if (interactiveWaiting) {
        await sleep(200);
        continue;
      }
      const scanDelay = waitForWindow(now, "scan");
      if (!blocked && scanDelay === 0 && scanWaiting && scanInFlight < scanCap) {
        const waiter = take("scan");
        if (waiter) launch(waiter);
        continue;
      }
      if (!scanWaiting) break;
      if (scanInFlight > 0 && (blocked || scanDelay > 0)) break;
      await sleep(Math.min(blocked ? blockedUntil - now : scanDelay || 500, 1_000));
    }
  } finally {
    pumping = false;
  }
}

/** Interactive quotes jump ahead of scanner work. Still one request in flight. */
function enqueue(url: string, init: RequestInit, lane: JupiterLane): Promise<Response> {
  return new Promise((resolve, reject) => {
    const waiter = { url, init, lane, enqueuedAt: Date.now(), resolve, reject };
    if (lane === "interactive") {
      const scanAt = waiters.findIndex((item) => item.lane === "scan");
      if (scanAt === -1) waiters.push(waiter);
      else waiters.splice(scanAt, 0, waiter);
    } else {
      waiters.push(waiter);
    }
    void pump();
  });
}

async function send(url: string, init: RequestInit, lane: JupiterLane): Promise<Response> {
  try {
    return await enqueue(url, init, lane);
  } catch (error) {
    if (error instanceof JupiterError) throw error;
    throw new JupiterError("Jupiter network error");
  }
}

function platformFeeBps(): string | undefined {
  const account = process.env.JUPITER_FEE_ACCOUNT?.trim() ?? "";
  if (!account) return undefined;
  const bps = process.env.JUPITER_PLATFORM_FEE_BPS?.trim() ?? "";
  if (!/^\d+$/.test(bps) || Number(bps) > 10_000) {
    throw new JupiterError("JUPITER_PLATFORM_FEE_BPS must be an integer from 0 to 10000 when JUPITER_FEE_ACCOUNT is set");
  }
  return bps;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

export function parseJupiterQuote(body: unknown): ParsedQuote {
  const root = asRecord(body);
  if (!root) throw new JupiterError("Jupiter quote payload was not an object");
  if (typeof root.error === "string") throw new JupiterError(root.error.slice(0, 180));
  const routePlan = root.routePlan;
  if (!Array.isArray(routePlan) || routePlan.length === 0) throw new JupiterError("NO_ROUTE", "NO_ROUTE");
  if (root.outputMint === USDC_MINT) throw new JupiterError("Jupiter output mint was USDC");
  const outRaw = root.outAmount;
  if (typeof outRaw !== "string" || !/^\d+$/.test(outRaw) || outRaw === "0") {
    throw new JupiterError("Jupiter outAmount is missing");
  }
  const impact = root.priceImpactPct;
  if (typeof impact !== "string" || impact.trim() === "") throw new JupiterError("Jupiter price impact is missing");
  return { outAmount: BigInt(outRaw), priceImpactPct: impact, quoteResponse: root };
}

export async function quoteUsdcToMint(outputMint: string, usdcAtoms: bigint, lane: JupiterLane = "interactive"): Promise<ParsedQuote> {
  const url = new URL(QUOTE_URL);
  url.searchParams.set("inputMint", USDC_MINT);
  url.searchParams.set("outputMint", outputMint);
  url.searchParams.set("amount", usdcAtoms.toString());
  url.searchParams.set("slippageBps", "50");
  url.searchParams.set("restrictIntermediateTokens", "true");
  url.searchParams.set("instructionVersion", "V2");
  const feeBps = platformFeeBps();
  if (feeBps !== undefined) url.searchParams.set("platformFeeBps", feeBps);
  const response = await send(url.toString(), { headers: headers(), cache: "no-store" }, lane);
  if (response.status === 400) throw new JupiterError("NO_ROUTE", "NO_ROUTE");
  if (!response.ok) throw new JupiterError(`Jupiter HTTP ${response.status}`);
  try {
    return parseJupiterQuote(await response.json() as unknown);
  } catch (error) {
    if (error instanceof JupiterError) throw error;
    throw new JupiterError("Jupiter returned a non-JSON body");
  }
}

export async function buildSwapTransaction(quoteResponse: unknown, userPublicKey: string): Promise<string> {
  const quote = asRecord(quoteResponse);
  if (!quote || quote.inputMint !== USDC_MINT || typeof quote.outputMint !== "string" || typeof quote.outAmount !== "string") {
    throw new JupiterError("quoteResponse is not a USDC Jupiter quote");
  }
  const payload: Record<string, unknown> = { quoteResponse, userPublicKey, dynamicComputeUnitLimit: true };
  const feeAccount = process.env.JUPITER_FEE_ACCOUNT?.trim();
  if (feeAccount) payload.feeAccount = feeAccount;
  const response = await send(SWAP_URL, {
    method: "POST",
    headers: { ...headers(), "content-type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  }, "interactive");
  if (!response.ok) throw new JupiterError(`Jupiter HTTP ${response.status}`);
  const body = asRecord(await response.json() as unknown);
  const tx = body?.swapTransaction;
  if (typeof tx !== "string" || tx.length < 32) throw new JupiterError("Jupiter did not return a swap transaction");
  return tx;
}
