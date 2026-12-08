"use client";

import { DeskTabs } from "@/components/DeskTabs";
import { candleWindow } from "@/lib/chart-candles";
import { formatPlainUsd, formatSignedPct, formatUsd2, microToUsd } from "@/components/display";
import { PriceChart, type ChartMeta, type PriceLine } from "@/components/PriceChart";
import { nextLiquidLeg } from "@/components/quote-view";
import { formatBps } from "@/lib/router/format";
import type { CatalogTicker, PublicLeg, PublicQuote, ScanBody } from "@/lib/router/public";
import { useState } from "react";

const DAYS = ["1", "7", "30"] as const;

function lineFor(leg: PublicLeg | undefined): PriceLine | null {
  const micro = leg?.effectivePriceMicroUsd;
  if (!leg || !micro) return null;
  const usd = microToUsd(micro);
  if (usd === null) return null;
  return { title: `${leg.issuerLabel} ${formatUsd2(micro)}`, usd };
}

export function MarketStage({
  catalog,
  ticker,
  quote,
  amount,
  scan,
  pending,
  refreshing,
  onRefresh,
  onPick,
}: {
  catalog: CatalogTicker[];
  ticker: string;
  quote: PublicQuote | null;
  amount: string;
  scan: ScanBody | null;
  pending: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onPick: (symbol: string) => void;
}) {
  const [days, setDays] = useState<(typeof DAYS)[number]>("7");
  const [meta, setMeta] = useState<ChartMeta | null>(null);
  const [metaKey, setMetaKey] = useState(`${ticker}:${days}`);
  const key = `${ticker}:${days}`;
  if (metaKey !== key) {
    setMetaKey(key);
    setMeta(null);
  }
  const selected = catalog.find((row) => row.symbol === ticker);
  const route = quote && quote.symbol === ticker ? quote : null;
  const bestLeg = route?.legs.find((leg) => leg.issuer === route.bestLiquid?.issuer);
  const best = lineFor(bestLeg);
  const next = lineFor(route ? nextLiquidLeg(route) : undefined);
  const change = meta ? formatSignedPct(meta.changePct) : "—";
  const range = meta ? `${formatPlainUsd(meta.low)} – ${formatPlainUsd(meta.high)}` : "—";

  return (
    <section className="stage">
      <div key={ticker} className="asset enter">
        <div className="asset-id">
          <span className="avatar lg pop">{ticker.slice(0, 2)}</span>
          <div>
            <h1>{ticker}</h1>
            <div className="badges">
              {(selected?.legs ?? []).map((leg) => <span key={leg.issuer}>{leg.issuerLabel}</span>)}
            </div>
          </div>
        </div>
        <div className="kpis">
          <Kpi label="Best price" value={route?.bestLiquid ? formatUsd2(route.bestLiquid.effectivePriceMicroUsd) : "—"} mark />
          <Kpi label="CG ref" value={route?.bestLiquid?.referenceMicroUsd ? formatUsd2(route.bestLiquid.referenceMicroUsd) : "—"} />
          <Kpi label="Liquid spread" value={route?.liquidSpreadBps == null ? "—" : formatBps(route.liquidSpreadBps)} tone={route?.liquidSpreadBps == null ? "" : "up"} />
          <Kpi label="Change" value={change} tone={meta === null ? "" : meta.changePct < 0 ? "bad" : meta.changePct > 0 ? "up" : ""} />
          <Kpi label={`${days}D range`} value={range} />
        </div>
      </div>
      <div key={`${ticker}-${days}`} className="chart-panel enter">
        <div className="chart-meta">
          <span className="live-badge">Live spread overlay</span>
          <span>{candleWindow(days).label}</span>
          <a className="attrib" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Powered by CoinGecko API</a>
        </div>
        <PriceChart ticker={ticker} days={days} best={best} next={next} onMeta={setMeta} />
        <div className="chart-tools">
          <div className="seg">
            {DAYS.map((window) => (
              <button key={window} type="button" className={days === window ? "on" : ""} onClick={() => setDays(window)}>{`${window}D`}</button>
            ))}
          </div>
        </div>
      </div>
      <DeskTabs ticker={ticker} amount={amount} quote={quote} scan={scan} pending={pending} refreshing={refreshing} onRefresh={onRefresh} onPick={onPick} />
    </section>
  );
}

function Kpi({ label, value, tone = "", mark }: { label: string; value: string; tone?: string; mark?: boolean }) {
  return (
    <div className={mark ? "kpi mark" : "kpi"}>
      <span>{label}</span>
      <strong key={value} className={tone ? `num flip ${tone}` : "num flip"}>{value}</strong>
    </div>
  );
}
