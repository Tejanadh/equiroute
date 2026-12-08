"use client";

import { formatUsd2, formatUtcClock } from "@/components/display";
import { formatBps } from "@/lib/router/format";
import type { PublicQuote, ScanBody } from "@/lib/router/public";
import { useState } from "react";

type SortKey = "symbol" | "ref" | "spread" | "save";

function refMicro(row: PublicQuote): bigint {
  const micro = row.bestLiquid?.referenceMicroUsd;
  return micro && /^\d+$/.test(micro) ? BigInt(micro) : -1n;
}

function statusOf(row: PublicQuote): { label: string; tone: string } {
  const liquid = row.legs.filter((leg) => leg.ok && leg.impact !== "HIGH_IMPACT").length;
  if (liquid >= 2) return { label: "Liquid", tone: "up" };
  if (liquid === 1) return { label: "Single", tone: "" };
  if (row.worstTrap) return { label: "Trap", tone: "warn" };
  return { label: "No route", tone: "bad" };
}

export function ScannerPanel({
  scan,
  pending,
  refreshing,
  active,
  onRefresh,
  onPick,
}: {
  scan: ScanBody | null;
  pending: boolean;
  refreshing: boolean;
  active: string;
  onRefresh: () => void;
  onPick: (symbol: string) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "spread", dir: -1 });
  const rows = (scan?.tickers ?? []).slice().sort((left, right) => compare(left, right, sort.key) * sort.dir);

  function toggle(key: SortKey) {
    setSort((current) => current.key === key ? { key, dir: current.dir === 1 ? -1 : 1 } : { key, dir: key === "symbol" ? 1 : -1 });
  }

  return (
    <div className="table-wrap">
      <div className="board-head">
        <span className="clock num">{formatUtcClock(scan?.quotedAt)}{scan?.stale ? " stale" : ""}</span>
        <button type="button" className={refreshing ? "icon-btn spin" : "icon-btn"} aria-label="Refresh" onClick={onRefresh}>↻</button>
      </div>
      {pending || refreshing || scan?.pending ? <div className="progress" aria-hidden><span /></div> : null}
      <table>
        <thead>
          <tr>
            <th><button type="button" onClick={() => toggle("symbol")}>Asset</button></th>
            <th className="right"><button type="button" onClick={() => toggle("ref")}>CG Ref</button></th>
            <th>Best Issuer</th>
            <th className="right"><button type="button" onClick={() => toggle("spread")}>Liquid Spread</button></th>
            <th className="right"><button type="button" onClick={() => toggle("save")}>Est. Savings</button></th>
            <th>Trap</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const status = statusOf(row);
            return (
              <tr key={row.symbol} className={row.symbol === active ? "row active" : "row"} style={{ animationDelay: `${Math.min(index, 16) * 45}ms` }} onClick={() => onPick(row.symbol)}>
                <td className="sym">{row.symbol}</td>
                <td className="num right">{row.bestLiquid?.referenceMicroUsd ? formatUsd2(row.bestLiquid.referenceMicroUsd) : "—"}</td>
                <td>{row.bestLiquid?.issuerLabel ?? "—"}</td>
                <td className="num right up">{row.liquidSpreadBps === null ? "—" : formatBps(row.liquidSpreadBps)}</td>
                <td className="num right">{row.liquidSavingsMicroUsd === null ? "—" : formatUsd2(row.liquidSavingsMicroUsd)}</td>
                <td className={row.worstTrap ? "warn" : ""}>{row.worstTrap?.issuerLabel ?? "—"}</td>
                <td className={status.tone}>{status.label}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!scan || scan.tickers.length === 0 ? <p className="rail-empty">{scan?.pending ? "Quoting issuers…" : "Loading cross-issuer spreads…"}</p> : null}
    </div>
  );
}

function compare(left: PublicQuote, right: PublicQuote, key: SortKey): number {
  if (key === "symbol") return left.symbol.localeCompare(right.symbol);
  if (key === "ref") return refMicro(left) < refMicro(right) ? -1 : refMicro(left) > refMicro(right) ? 1 : 0;
  const a = BigInt(key === "spread" ? left.liquidSpreadBps ?? "-1" : left.liquidSavingsMicroUsd ?? "-1");
  const b = BigInt(key === "spread" ? right.liquidSpreadBps ?? "-1" : right.liquidSavingsMicroUsd ?? "-1");
  return a < b ? -1 : a > b ? 1 : 0;
}
