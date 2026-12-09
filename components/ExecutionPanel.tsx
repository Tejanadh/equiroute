"use client";

import { formatShareCount, formatShares4, formatUsd2, microToUsd } from "@/components/display";
import { bestExecutable, nextLiquidLeg } from "@/components/quote-view";
import { amountMatchesSpent, confirmationFailure } from "@/lib/router/buy-guard";
import { formatBps, formatImpactPct, shortMint } from "@/lib/router/format";
import type { CatalogTicker, PublicLeg, PublicQuote } from "@/lib/router/public";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import { useState } from "react";

const CLIPS = ["100", "1000", "5000", "10000"] as const;

async function pollSignature(connection: Connection, signature: string): Promise<{ err: unknown } | null> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const { value } = await connection.getSignatureStatuses([signature]);
    const status = value[0];
    if (status?.err) return status;
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return status;
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  return null;
}

function clipLabel(clip: string): string {
  if (clip === "100") return "$100";
  if (clip === "1000") return "$1K";
  if (clip === "5000") return "$5K";
  return "$10K";
}

export function ExecutionPanel({
  catalog,
  ticker,
  amount,
  quote,
  error,
  pending,
  onAmount,
  onShare,
}: {
  catalog: CatalogTicker[];
  ticker: string;
  amount: string;
  quote: PublicQuote | null;
  error: string | null;
  pending: boolean;
  onAmount: (amount: string) => void;
  onShare: () => void;
}) {
  const { publicKey, sendTransaction, connected } = useWallet();
  const { connection } = useConnection();
  const { setVisible } = useWalletModal();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [phase, setPhase] = useState<"idle" | "signing" | "confirming" | "confirmed">("idle");
  const [swapError, setSwapError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const quoted = quote && quote.symbol === ticker ? quote : null;
  const amountMatches = quoted ? amountMatchesSpent(amount, quoted.spentMicroUsd) : false;
  const route = quoted && !pending && amountMatches ? quoted : null;
  const tradable = route ? bestExecutable(route) : undefined;
  const next = route ? nextLiquidLeg(route) : undefined;
  const shares = tradable?.outAmount && tradable.decimals !== undefined ? formatShareCount(tradable.outAmount, tradable.decimals) : "—";
  const coin = catalog.find((row) => row.symbol === ticker)?.legs.find((leg) => leg.issuer !== "ondo" && leg.coinId)?.coinId
    ?? catalog.find((row) => row.symbol === ticker)?.legs.find((leg) => leg.coinId)?.coinId;
  const mint = tradable?.mint ?? null;
  const efficiency = route?.bestLiquid && next?.effectivePriceMicroUsd ? fillRatio(route.bestLiquid.effectivePriceMicroUsd, next.effectivePriceMicroUsd) : null;

  async function execute() {
    if (side !== "buy" || pending) return;
    if (!connected || !publicKey) {
      setVisible(true);
      return;
    }
    if (!tradable?.quoteResponse || !route || !amountMatchesSpent(amount, route.spentMicroUsd)) return;
    setPhase("signing");
    setSwapError(null);
    setSignature(null);
    try {
      const response = await fetch("/api/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          quoteResponse: tradable.quoteResponse,
          userPublicKey: publicKey.toBase58(),
          legs: route.legs.map((leg) => ({ ok: leg.ok, issuer: leg.issuer, error: leg.error })),
        }),
      });
      const body = await response.json() as { swapTransaction?: string; error?: string };
      if (!response.ok || typeof body.swapTransaction !== "string") {
        setSwapError(body.error ?? "Swap build failed.");
        setPhase("idle");
        return;
      }
      const raw = Uint8Array.from(atob(body.swapTransaction), (char) => char.charCodeAt(0));
      const tx = VersionedTransaction.deserialize(raw);
      const sig = await sendTransaction(tx, connection);
      setSignature(sig);
      setPhase("confirming");
      const status = await pollSignature(connection, sig);
      if (!status) {
        setSwapError("The signature was sent, but confirmation did not finish.");
        setPhase("idle");
        return;
      }
      const failure = confirmationFailure(status);
      if (failure) {
        setSwapError(failure);
        setPhase("idle");
        return;
      }
      setPhase("confirmed");
    } catch (caught) {
      setSwapError(caught instanceof Error ? caught.message : "Swap failed.");
      setPhase("idle");
    }
  }

  const usdcBox = (
    <div className="pay-box">
      <div className="pay-top">
        <span>{side === "buy" ? "You Pay" : "You Receive"}</span>
        <div className="mini-pills">
          {CLIPS.map((clip) => (
            <button key={clip} type="button" className={amount === clip ? "on num" : "num"} onClick={() => onAmount(clip)}>{clipLabel(clip)}</button>
          ))}
        </div>
      </div>
      <div className="pay-bottom">
        <input className="num pay-input" inputMode="decimal" aria-label="USDC amount" value={amount} onChange={(event) => onAmount(event.target.value)} />
        <span className="token-pill">USDC</span>
      </div>
    </div>
  );
  const shareBox = (
    <div className="pay-box">
      <div className="pay-top">
        <span>{side === "buy" ? "Position size" : "You pay"}</span>
        {pending && !route ? <span>Quoting…</span> : null}
      </div>
      <div className="pay-bottom">
        <p key={shares} className="receive num flip">{shares === "—" ? "—" : `${shares} sh`}</p>
        <span className="token-pill">{ticker}</span>
      </div>
      <p className="via">{side === "sell" ? "Inverse of the live USDC → best issuer quote." : route?.bestLiquid ? `via ${route.bestLiquid.issuerLabel}` : "Best route appears when the quote lands"}</p>
    </div>
  );

  return (
    <aside className="ticket">
      <div className="mode">
        <button type="button" className={side === "buy" ? "buy on" : "buy"} onClick={() => setSide("buy")}>Buy</button>
        <button type="button" className="sell" disabled title="Sell is quote-only">Sell</button>
      </div>
      <div className="ticket-card">
        {side === "buy" ? usdcBox : shareBox}
        {side === "buy" ? shareBox : usdcBox}
        {error ? <p className="err">{error}</p> : null}
        <div className="routes">
          {route ? route.legs.map((leg, index) => (
            <IssuerRow key={leg.id} index={index} leg={leg} bestIssuer={route.bestLiquid?.issuer ?? null} bestMicro={route.bestLiquid?.effectivePriceMicroUsd ?? null} />
          )) : <p className="via wait">Waiting on {ticker}.</p>}
        </div>
        <button type="button" className={side === "buy" && tradable ? "cta ready" : "cta"} disabled={pending || !amountMatches || !tradable || phase === "signing" || phase === "confirming"} onClick={() => void execute()}>
          {tradable ? "Execute best route" : "Waiting on quote"}
        </button>
        <p className="via">Sell is quote-only.</p>
        <p className="status-line num">
          {phase === "signing" ? "Signing…" : null}
          {phase === "confirming" ? "Confirming…" : null}
          {signature ? <a href={`https://solscan.io/tx/${signature}`}>{phase === "confirmed" ? "Confirmed · Solscan" : "Signature · Solscan"}</a> : null}
          {swapError ? <span className="bad">{swapError}</span> : null}
        </p>
      </div>
      <div className="intel">
        <p className="routes-label">Spread Breakdown</p>
        <div className="spread-bar" aria-hidden><span style={{ width: efficiency === null ? "0%" : `${efficiency}%` }} /></div>
        <p className="via">{efficiency === null || !route?.bestLiquid || !next ? "Needs two liquid issuers." : `${route.bestLiquid.issuerLabel} fills at ${efficiency}% of ${next.issuerLabel}`}</p>
        <div className="mini-stats">
          <Mini label="Est. Savings" value={route?.liquidSavingsMicroUsd ? formatUsd2(route.liquidSavingsMicroUsd) : "—"} />
          <Mini label="Price Impact" value={tradable?.priceImpactPct ? formatImpactPct(tradable.priceImpactPct) : "—"} />
          <Mini label="CG Deviation" value={tradable?.spreadVsReferenceBps == null ? "—" : formatBps(tradable.spreadVsReferenceBps)} />
        </div>
        <div className="link-pills">
          {mint ? <a href={`https://solscan.io/token/${mint}`}>Solscan Mint</a> : <span>Solscan Mint</span>}
          {coin ? <a href={`https://www.coingecko.com/en/coins/${coin}`}>CoinGecko RWA</a> : <span>CoinGecko RWA</span>}
          <button type="button" disabled={!route} onClick={onShare}>Share Spread Card</button>
        </div>
        <p className="via">Execution via Jupiter</p>
      </div>
    </aside>
  );
}

function fillRatio(bestMicro: string, nextMicro: string): number | null {
  const best = microToUsd(bestMicro);
  const next = microToUsd(nextMicro);
  if (best === null || next === null || next <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((best / next) * 100)));
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div className="mini"><span>{label}</span><strong key={value} className="num flip">{value}</strong></div>;
}

function IssuerRow({ index, leg, bestMicro, bestIssuer }: { index: number; leg: PublicLeg; bestMicro: string | null; bestIssuer: string | null }) {
  const atoms = leg.outAmount;
  const decimals = leg.decimals;
  const price = leg.effectivePriceMicroUsd;
  if (!leg.ok || leg.impact === "HIGH_IMPACT" || !atoms || decimals === undefined || !price) {
    const detail = leg.impact === "HIGH_IMPACT" && price ? `Trap Avoided ${formatUsd2(price)}/sh` : leg.error ?? "No Route";
    return <p className="route-skip enter" style={{ animationDelay: `${index * 70}ms` }}>{leg.issuerLabel} · {detail}</p>;
  }
  const best = leg.issuer === bestIssuer;
  const versus = bestMicro ? formatBps(bpsAgainst(bestMicro, price)) : "—";
  return (
    <div className={best ? "route best enter" : "route enter"} style={{ animationDelay: `${index * 70}ms` }}>
      <div>
        <strong>{leg.issuerLabel}</strong>
        {best ? <span className="best-badge">BEST</span> : null}
        <span className="mint num">{leg.mint ? shortMint(leg.mint) : "—"}</span>
      </div>
      <div className="route-num num">
        <span>{formatShares4(atoms, decimals)}</span>
        <span>{formatUsd2(price)} · {versus}</span>
      </div>
    </div>
  );
}

function bpsAgainst(cheap: string, price: string): string {
  const left = BigInt(cheap);
  const right = BigInt(price);
  if (left <= 0n || right < left) return "0";
  return (((right - left) * 10_000n) / left).toString();
}
