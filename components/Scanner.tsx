"use client";

import { formatBps } from "@/lib/router/format";
import { useState } from "react";

type ScanLeg = { ok: boolean; issuerLabel: string; error?: string; effectivePriceMicroUsd?: string };
type ScanTicker = { symbol: string; name: string; spreadBps: string | null; legs: ScanLeg[] };
type ScanBody = { ok: true; sizeUsd: string; tickers: ScanTicker[] } | { ok: false; error?: string };

const SIZES = ["1000", "5000", "10000"] as const;

export function Scanner() {
  const [sizeUsd, setSizeUsd] = useState<(typeof SIZES)[number]>("1000");
  const [rows, setRows] = useState<ScanTicker[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onScan() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/scanner?sizeUsd=${sizeUsd}`);
      const body = await response.json() as ScanBody;
      if (!body.ok) {
        setRows(null);
        setError(body.error ?? "Scanner failed.");
        return;
      }
      setRows(body.tickers);
    } catch {
      setRows(null);
      setError("Scanner request failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h2>Spread scanner</h2>
      <form className="desk" onSubmit={(event) => { event.preventDefault(); void onScan(); }}>
        <label>
          Clip USDC
          <select value={sizeUsd} onChange={(event) => setSizeUsd(event.target.value as (typeof SIZES)[number])}>
            {SIZES.map((size) => <option key={size} value={size}>${size}</option>)}
          </select>
        </label>
        <button type="submit" disabled={pending}>{pending ? "Scanning" : "Scan"}</button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      {rows ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Ticker</th><th>Spread</th><th>Routes</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.symbol}>
                  <td>{row.symbol}</td>
                  <td>{row.spreadBps === null ? "—" : formatBps(row.spreadBps)}</td>
                  <td>{row.legs.map((leg) => leg.ok ? leg.issuerLabel : `${leg.issuerLabel} failed`).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="note">Scanner quotes a liquid spotlight. The full registry comes back on the response as catalog.</p>}
    </section>
  );
}
