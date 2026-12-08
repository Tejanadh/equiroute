"use client";

import { ScannerPanel } from "@/components/ScannerPanel";
import { formatImpactPct, shortMint } from "@/lib/router/format";
import type { PublicLeg, PublicQuote, ScanBody } from "@/lib/router/public";
import { useEffect, useState } from "react";

type Tab = "spreads" | "safety" | "json";
type CompareRoute = { issuer: string; mint: string; multiplier?: number; effectivePrice: number };
type CompareBody = {
  symbol: string;
  routes: CompareRoute[];
  dropped: { issuer: string; reason: string }[];
};

function isCompare(value: unknown): value is CompareBody {
  if (typeof value !== "object" || value === null || !("routes" in value) || !("dropped" in value)) return false;
  const row = value as { routes: unknown; dropped: unknown; symbol?: unknown };
  return typeof row.symbol === "string" && Array.isArray(row.routes) && Array.isArray(row.dropped);
}

export function DeskTabs({
  ticker,
  amount,
  quote,
  scan,
  pending,
  refreshing,
  onRefresh,
  onPick,
}: {
  ticker: string;
  amount: string;
  quote: PublicQuote | null;
  scan: ScanBody | null;
  pending: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onPick: (symbol: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("spreads");
  const [origin, setOrigin] = useState("");
  const [compare, setCompare] = useState<CompareBody | null>(null);
  const [raw, setRaw] = useState<unknown>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const route = quote && quote.symbol === ticker ? quote : null;

  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    if (tab === "spreads" || !/^\d+(\.\d{1,6})?$/.test(amount)) return;
    const controller = new AbortController();
    setCompareError(null);
    void (async () => {
      try {
        const response = await fetch("/api/compare-stock", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ symbol: ticker, amountUsdc: Number(amount) }),
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (controller.signal.aborted) return;
        setRaw(body);
        if (!response.ok || !isCompare(body)) {
          const message = typeof body === "object" && body !== null && "error" in body ? String(body.error) : "Compare failed.";
          setCompare(null);
          setCompareError(message);
          return;
        }
        setCompare(body.symbol === ticker ? body : null);
      } catch {
        if (!controller.signal.aborted) setCompareError("Compare failed.");
      }
    })();
    return () => controller.abort();
  }, [tab, ticker, amount]);

  const curl = `curl -s -X POST ${origin}/api/compare-stock -H 'content-type: application/json' -d '{"symbol":"${ticker}","amountUsdc":${/^\d+(\.\d{1,6})?$/.test(amount) ? amount : "0"}}'`;

  return (
    <section className="desk-tabs">
      <div className="tab-bar">
        <button type="button" className={tab === "spreads" ? "on" : ""} onClick={() => setTab("spreads")}>Spreads</button>
        <button type="button" className={tab === "safety" ? "on" : ""} onClick={() => setTab("safety")}>Safety</button>
        <button type="button" className={tab === "json" ? "on" : ""} onClick={() => setTab("json")}>Compare</button>
      </div>
      <div key={tab} className="pane">
        {tab === "spreads" ? (
          <ScannerPanel scan={scan} pending={pending} refreshing={refreshing} active={ticker} onRefresh={onRefresh} onPick={onPick} />
        ) : null}
        {tab === "safety" ? <Safety route={route} compare={compare} error={compareError} /> : null}
        {tab === "json" ? (
          <div className="json-pane">
            <pre className="num">{curl}</pre>
            <pre className="num">{compareError ?? (raw === null ? "Loading compare…" : JSON.stringify(raw, null, 2))}</pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Safety({ route, compare, error }: { route: PublicQuote | null; compare: CompareBody | null; error: string | null }) {
  if (!route) return <p className="rail-empty">Waiting on the live quote.</p>;
  return (
    <div className="safety">
      {error ? <p className="err">{error}</p> : null}
      {route.legs.map((leg) => <SafetyRow key={leg.id} leg={leg} compare={compare} />)}
      <Dropped compare={compare} />
    </div>
  );
}

function SafetyRow({ leg, compare }: { leg: PublicLeg; compare: CompareBody | null }) {
  const matched = compare?.routes.find((row) => row.issuer === leg.issuer);
  const dropped = compare?.dropped.find((row) => row.issuer === leg.issuer);
  const mint = leg.mint;
  return (
    <article className="safety-row">
      <header>
        <strong>{leg.issuerLabel}</strong>
        <span className={leg.impact === "HIGH_IMPACT" || !leg.ok ? "bad" : "up"}>{leg.impact ?? leg.status ?? (leg.ok ? "OK" : "NO_ROUTE")}</span>
      </header>
      <p className="num">
        {mint ? <a href={`https://solscan.io/token/${mint}`}>{shortMint(mint)}</a> : "—"}
        {" · "}
        {leg.decimals === undefined ? "—" : `${leg.decimals}d`}
        {" · scaled "}
        {typeof matched?.multiplier === "number" ? matched.multiplier.toString() : "—"}
        {" · impact "}
        {leg.priceImpactPct ? formatImpactPct(leg.priceImpactPct) : "—"}
      </p>
      {!leg.ok || leg.impact === "HIGH_IMPACT" || dropped ? (
        <p className="reason">{[leg.error, leg.status, leg.impact === "HIGH_IMPACT" ? "HIGH_IMPACT" : null, dropped?.reason].filter(Boolean).join(" · ")}</p>
      ) : null}
    </article>
  );
}

function Dropped({ compare }: { compare: CompareBody | null }) {
  const rows = compare?.dropped ?? [];
  if (rows.length === 0) return null;
  return (
    <div className="dropped">
      {rows.map((row) => <p key={`${row.issuer}-${row.reason}`} className="reason">{row.issuer}: {row.reason}</p>)}
    </div>
  );
}
