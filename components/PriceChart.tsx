"use client";

import { candleWindow, candlesFromPrices } from "@/lib/chart-candles";
import { equirouteKlineStyles } from "@/components/kline-theme";
import type { Chart, LineType } from "klinecharts";
import { useEffect, useRef, useState } from "react";

type ChartPoint = { t: number; usd: number };

export type ChartMeta = { changePct: number; high: number; low: number };
export type PriceLine = { title: string; usd: number };

type Props = {
  ticker: string;
  days: "1" | "7" | "30";
  best: PriceLine | null;
  next: PriceLine | null;
  onMeta: (meta: ChartMeta | null) => void;
};

function isPoint(value: unknown): value is ChartPoint {
  if (typeof value !== "object" || value === null) return false;
  const row = value as { t?: unknown; usd?: unknown };
  return typeof row.t === "number" && typeof row.usd === "number" && row.usd > 0;
}

function drawLines(chart: Chart, best: PriceLine | null, next: PriceLine | null, dashed: LineType) {
  chart.removeOverlay({ name: "horizontalStraightLine" });
  for (const line of [best, next]) {
    if (!line || !Number.isFinite(line.usd) || line.usd <= 0) continue;
    chart.createOverlay({
      name: "horizontalStraightLine",
      lock: true,
      points: [{ value: line.usd }],
      styles: {
        line: {
          color: line === best ? "#3DDC84" : "#8a8a93",
          size: 1,
          style: dashed,
          dashedValue: [4, 4],
        },
      },
    });
  }
}

export function PriceChart({ ticker, days, best, next, onMeta }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const linesRef = useRef({ best, next });
  linesRef.current = { best, next };
  const onMetaRef = useRef(onMeta);
  onMetaRef.current = onMeta;
  const [points, setPoints] = useState<ChartPoint[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "miss">("loading");

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setPoints(null);
    onMetaRef.current(null);
    void (async () => {
      try {
        const response = await fetch(`/api/chart?ticker=${encodeURIComponent(ticker)}&days=${days}`, { signal: controller.signal });
        const body: unknown = await response.json();
        if (controller.signal.aborted) return;
        const record = typeof body === "object" && body !== null ? body as { ok?: unknown; points?: unknown; changePct?: unknown; high?: unknown; low?: unknown } : null;
        const series = Array.isArray(record?.points) ? record.points.filter(isPoint) : [];
        if (!response.ok || record?.ok !== true || series.length < 2 || typeof record.changePct !== "number" || typeof record.high !== "number" || typeof record.low !== "number") {
          setStatus("miss");
          return;
        }
        setPoints(series);
        onMetaRef.current({ changePct: record.changePct, high: record.high, low: record.low });
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("miss");
      }
    })();
    return () => controller.abort();
  }, [ticker, days]);

  useEffect(() => {
    const el = host.current;
    if (!el || !points) return;
    let dead = false;
    let cleanup = () => {};
    void (async () => {
      try {
        const { init, dispose, ActionType, LineType } = await import("klinecharts");
        if (dead || !host.current) return;
        const view = init(host.current, { styles: equirouteKlineStyles });
        if (!view) {
          setStatus("miss");
          return;
        }
        const bars = candlesFromPrices(points, candleWindow(days).ms).map((candle) => ({
          timestamp: candle.t,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
        }));
        view.setPriceVolumePrecision(2, 0);
        view.setTimezone("UTC");
        view.setBarSpace(days === "1" ? 6 : 8);
        view.applyNewData(bars);
        try {
          view.createIndicator({ name: "MA", calcParams: [20] }, false, { id: "candle_pane" });
        } catch {
          // Candles still draw if the moving average cannot attach.
        }
        view.scrollToRealTime();
        chartRef.current = view;
        drawLines(view, linesRef.current.best, linesRef.current.next, LineType.Dashed);
        view.subscribeAction(ActionType.OnDataReady, () => {
          drawLines(view, linesRef.current.best, linesRef.current.next, LineType.Dashed);
        });
        const observer = new ResizeObserver(() => view.resize());
        observer.observe(host.current);
        cleanup = () => {
          observer.disconnect();
          chartRef.current = null;
          dispose(view);
        };
        if (dead) cleanup();
      } catch {
        if (!dead) setStatus("miss");
      }
    })();
    return () => {
      dead = true;
      cleanup();
    };
  }, [points, days]);

  useEffect(() => {
    const chart = chartRef.current;
    if (chart) drawLines(chart, best, next, "dashed" as LineType);
  }, [best, next]);

  return (
    <div className="chart-host">
      <div ref={host} className="chart-canvas" />
      {status === "loading" ? <p className="chart-note">Loading CoinGecko…</p> : null}
      {status === "miss" ? <p className="chart-note">CoinGecko chart unavailable.</p> : null}
    </div>
  );
}
