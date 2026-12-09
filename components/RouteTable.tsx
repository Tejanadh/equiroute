"use client";

import { SwapButton } from "@/components/SwapButton";
import { formatAtoms, formatBps, formatUsdFromMicro } from "@/lib/router/format";
import type { PublicQuote } from "@/lib/router/public";

export function RouteTable({ quote }: { quote: PublicQuote }) {
  const live = quote.legs.filter((leg) => leg.ok).length;
  const note = live === 0
    ? "No issuer returned a Jupiter route."
    : live === 1
      ? "Only one issuer returned a route, so this is not a cross-issuer spread."
      : "Ranked by Jupiter outAmount. Savings are versus the worst liquid issuer for this clip.";
  return (
    <>
      <p className="note">
        {quote.symbol} · {formatUsdFromMicro(quote.spentMicroUsd)} USDC
        {quote.spreadBps ? ` · cross-issuer ${formatBps(quote.spreadBps)}` : ""}. {note}
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Issuer</th>
              <th>Mint</th>
              <th>Effective</th>
              <th>Vs best</th>
              <th>Vs spot</th>
              <th>Impact</th>
              <th>Savings</th>
              <th>Shares</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {quote.legs.map((leg) => leg.ok && leg.effectivePriceMicroUsd && leg.outAmount && leg.decimals !== undefined ? (
              <tr key={leg.id} className={leg.best ? "best" : undefined}>
                <td>
                  {leg.issuerLabel}
                  {leg.best ? <span className="tag">BEST</span> : null}
                  {leg.impact === "HIGH_IMPACT" ? <span className="tag bad-tag">HIGH IMPACT</span> : null}
                </td>
                <td className="mint">{leg.mint}</td>
                <td>{formatUsdFromMicro(leg.effectivePriceMicroUsd)}</td>
                <td>{formatBps(leg.spreadVsBestBps ?? "0")}</td>
                <td>{leg.spreadVsReferenceBps == null ? "—" : formatBps(leg.spreadVsReferenceBps)}</td>
                <td>{leg.priceImpactPct}</td>
                <td>{formatUsdFromMicro(leg.savingsMicroUsd ?? "0")}</td>
                <td>{formatAtoms(leg.outAmount, leg.decimals)}</td>
                <td>{leg.quoteResponse ? <SwapButton quoteResponse={leg.quoteResponse} legs={quote.legs.map((row) => ({ ok: row.ok, issuer: row.issuer, error: row.error }))} /> : null}</td>
              </tr>
            ) : (
              <tr key={leg.id}>
                <td>{leg.issuerLabel}</td>
                <td className="miss" colSpan={8}>{leg.error ?? "No executable route."}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
