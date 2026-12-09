import { PUBLIC_MAINNET_RPC, rpcMethodAllowed } from "@/lib/browser-rpc";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function upstream(): string {
  const dedicated = process.env.SOLANA_RPC_URL?.trim();
  if (dedicated) return dedicated;
  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  return configured && configured.length > 0 ? configured : PUBLIC_MAINNET_RPC;
}

function denied(id: unknown): NextResponse {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code: -32601, message: "Method not allowed" } },
    { status: 403 },
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400 },
    );
  }
  const calls = Array.isArray(payload) ? payload : [payload];
  if (calls.length === 0 || calls.length > 16) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } },
      { status: 400 },
    );
  }
  for (const call of calls) {
    if (typeof call !== "object" || call === null || Array.isArray(call)) return denied(null);
    const record = call as { method?: unknown; id?: unknown };
    if (typeof record.method !== "string" || !rpcMethodAllowed(record.method)) return denied(record.id ?? null);
  }
  try {
    const response = await fetch(upstream(), {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const text = await response.text();
    return new NextResponse(text, {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: "RPC upstream failed" } },
      { status: 502 },
    );
  }
}
