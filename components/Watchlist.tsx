"use client";

import { formatUsd2 } from "@/components/display";
import { formatBps } from "@/lib/router/format";
import type { CatalogTicker, PublicQuote, ScanBody } from "@/lib/router/public";
import { useState } from "react";

const SPOTLIGHT = ["NVDA", "TSLA", "AAPL", "META", "GOOGL", "AMZN"] as const;
const CLIPS = ["1000", "5000", "10000"] as const;

function clipLabel(clip: string): string {
  if (clip === "1000") return "$1K";
  if (clip === "5000") return "$5K";
  return "$10K";
}

function initials(symbol: string): string {
  return symbol.slice(0, 2);
}

export function Watchlist({
  catalog,
  scan,
  ticker,
  size,
  onSize,
  onPick,
}: {
  catalog: CatalogTicker[];
  scan: ScanBody | null;
  ticker: string;
  size: string;
  onSize: (size: string) => void;
  onPick: (symbol: string) => void;
}) {
  const [mode, setMode] = useState<"spot" | "all" | "top">("spot");
  const quotes = new Map((scan?.tickers ?? []).map((row) => [row.symbol, row]));
  const rows = mode === "top"
    ? (scan?.tickers ?? []).map((row) => row.symbol)
    : mode === "all"
      ? catalog.map((row) => row.symbol)
      : SPOTLIGHT.filter((symbol) => catalog.some((row) => row.symbol === symbol) || quotes.has(symbol));

  return (
    <aside className="rail">
      <div className="rail-tabs">
        <button type="button" className={mode === "spot" ? "on" : ""} onClick={() => setMode("spot")}>Spotlight</button>
        <button type="button" className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>All</button>
        <button type="button" className={mode === "top" ? "on" : ""} onClick={() => setMode("top")}>Spreads</button>
      </div>
      <div className="seg rail-clips">
        {CLIPS.map((clip) => (
          <button key={clip} type="button" className={size === clip ? "on num" : "num"} onClick={() => onSize(clip)}>{clipLabel(clip)}</button>
        ))}
      </div>
      <div key={mode} className="rail-list">
        {rows.map((symbol, index) => (
          <WatchRow key={symbol} index={index} symbol={symbol} catalog={catalog} quote={quotes.get(symbol) ?? null} active={symbol === ticker} onPick={onPick} />
        ))}
        {mode === "top" && rows.length === 0 ? <p className="rail-empty">Scanning live spreads…</p> : null}
      </div>
    </aside>
  );
}

function WatchRow({
  index,
  symbol,
  catalog,
  quote,
  active,
  onPick,
}: {
  index: number;
  symbol: string;
  catalog: CatalogTicker[];
  quote: PublicQuote | null;
  active: boolean;
  onPick: (symbol: string) => void;
}) {
  const count = catalog.find((row) => row.symbol === symbol)?.legs.length ?? quote?.legs.length ?? 0;
  const px = quote?.bestLiquid?.effectivePriceMicroUsd ?? quote?.bestLiquid?.referenceMicroUsd;
  const spread = quote?.liquidSpreadBps;
  return (
    <button type="button" className={active ? "watch on enter" : "watch enter"} style={{ animationDelay: `${Math.min(index, 14) * 36}ms` }} onClick={() => onPick(symbol)}>
      <span className="avatar">{initials(symbol)}</span>
      <span className="watch-id">
        <strong>{symbol}</strong>
        <span>{count > 0 ? `${count} issuers` : "—"}</span>
      </span>
      <span className="watch-px">
        <span key={px ?? "px"} className="num px flip">{px ? formatUsd2(px) : "—"}</span>
        <span key={spread ?? "bps"} className={spread == null ? "num sub flip" : "num up sub flip"}>{spread == null ? "—" : formatBps(spread)}</span>
      </span>
    </button>
  );
}
