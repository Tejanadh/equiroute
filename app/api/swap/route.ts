import { buildSwapTransaction, JupiterError } from "@/lib/jupiter";
import { rejectBusySwap } from "@/lib/router/busy";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const PUBKEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Swap body was not JSON." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ ok: false, error: "Swap body was not an object." }, { status: 400 });
  }
  const record = body as { quoteResponse?: unknown; userPublicKey?: unknown; legs?: unknown };
  if (typeof record.userPublicKey !== "string" || !PUBKEY.test(record.userPublicKey)) {
    return NextResponse.json({ ok: false, error: "userPublicKey is not a Solana address." }, { status: 400 });
  }
  const busy = rejectBusySwap(record.legs);
  if (busy) return NextResponse.json({ ok: false, error: busy }, { status: 409 });
  try {
    const swapTransaction = await buildSwapTransaction(record.quoteResponse, record.userPublicKey);
    return NextResponse.json({ swapTransaction });
  } catch (error) {
    const message = error instanceof JupiterError ? error.message : "Jupiter swap build failed";
    const status = message.startsWith("quoteResponse") ? 400 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
