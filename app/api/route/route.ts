import { NextResponse } from "next/server";
import { loadTicker } from "@/lib/registry/load";
import { executeTicker } from "@/lib/router/execute";
import { MathInputError, parseUsdToMicro } from "@/lib/router/math";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const ticker = url.searchParams.get("ticker") ?? "";
  let spent: bigint;
  try {
    spent = parseUsdToMicro(url.searchParams.get("amount") ?? "");
  } catch (error) {
    const message = error instanceof MathInputError
      ? "Amount must be a USD value greater than zero, with at most 6 decimal places."
      : "Amount is invalid.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
  try {
    const loaded = await loadTicker(ticker);
    if (!loaded) return NextResponse.json({ ok: false, error: "Unknown ticker." }, { status: 400 });
    const quoted = await executeTicker(loaded, spent, true);
    return NextResponse.json({ ok: true, ...quoted });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "Route failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
