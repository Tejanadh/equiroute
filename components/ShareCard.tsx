"use client";

import { formatUsd2, formatUtcClock } from "@/components/display";
import { formatBps, formatImpactPct } from "@/lib/router/format";
import type { PublicQuote } from "@/lib/router/public";
import { useEffect, useRef, useState } from "react";

export function shareText(quote: PublicQuote, clip: string): string {
  const best = quote.bestLiquid;
  const worst = quote.worstLiquid;
  const spread = quote.liquidSpreadBps === null ? "n/a" : formatBps(quote.liquidSpreadBps);
  const saved = quote.liquidSavingsMicroUsd === null ? "n/a" : formatUsd2(quote.liquidSavingsMicroUsd);
  const bestPx = best ? formatUsd2(best.effectivePriceMicroUsd) : "n/a";
  const worstPx = worst ? formatUsd2(worst.effectivePriceMicroUsd) : "n/a";
  const trap = quote.worstTrap
    ? ` Avoided ${quote.worstTrap.issuerLabel} illiquid trap at ${formatUsd2(quote.worstTrap.effectivePriceMicroUsd)}/sh (${formatImpactPct(quote.worstTrap.priceImpactPct)}).`
    : "";
  return `${quote.symbol} on Solana: best liquid ${best?.issuerLabel ?? "route"} ${bestPx}/sh vs ${worst?.issuerLabel ?? "next"} ${worstPx}/sh. Liquid spread ${spread}, est. savings ${saved} on a $${clip} clip.${trap} Powered by CoinGecko API · Execution via Jupiter`;
}

export function ShareCard({
  quote,
  clip,
  quotedAt,
  onClose,
}: {
  quote: PublicQuote;
  clip: string;
  quotedAt: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const text = shareText(quote, clip);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const mono = getComputedStyle(document.body).getPropertyValue("--font-mono").trim() || "monospace";
    const sans = getComputedStyle(document.body).getPropertyValue("--font-sans").trim() || "sans-serif";
    ctx.fillStyle = "#090b10";
    ctx.fillRect(0, 0, 1200, 675);
    ctx.strokeStyle = "#1f2638";
    ctx.strokeRect(32, 32, 1136, 611);
    ctx.fillStyle = "#8b94a7";
    ctx.font = `600 18px ${sans}`;
    ctx.fillText("EQUIROUTE  ·  SOLANA MAINNET", 64, 88);
    ctx.fillStyle = "#f3f5f8";
    ctx.font = `700 64px ${sans}`;
    ctx.fillText(quote.symbol, 64, 180);
    ctx.font = `500 28px ${mono}`;
    ctx.fillStyle = "#00d68f";
    const best = quote.bestLiquid;
    const worst = quote.worstLiquid;
    ctx.fillText(`BEST  ${best?.issuerLabel ?? "—"}  ${best ? formatUsd2(best.effectivePriceMicroUsd) : "—"}/sh`, 64, 260);
    ctx.fillStyle = "#f3f5f8";
    ctx.fillText(`WORST LIQUID  ${worst?.issuerLabel ?? "—"}  ${worst ? formatUsd2(worst.effectivePriceMicroUsd) : "—"}/sh`, 64, 312);
    ctx.fillStyle = "#f3f5f8";
    ctx.fillText(`SPREAD  ${quote.liquidSpreadBps === null ? "—" : formatBps(quote.liquidSpreadBps)}`, 64, 390);
    ctx.fillText(`SAVINGS  ${quote.liquidSavingsMicroUsd === null ? "—" : formatUsd2(quote.liquidSavingsMicroUsd)}   CLIP  $${clip}`, 64, 438);
    if (quote.worstTrap) {
      ctx.fillStyle = "#f5a623";
      ctx.font = `500 22px ${mono}`;
      ctx.fillText(`TRAP AVOIDED  ${quote.worstTrap.issuerLabel}  ${formatUsd2(quote.worstTrap.effectivePriceMicroUsd)}/sh`, 64, 500);
    }
    ctx.fillStyle = "#6a7386";
    ctx.font = `400 18px ${mono}`;
    ctx.fillText(formatUtcClock(quotedAt), 64, 570);
    ctx.fillText("Powered by CoinGecko API · Execution via Jupiter", 64, 606);
  }, [quote, clip, quotedAt]);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `equiroute-${quote.symbol}-${clip}.png`;
      link.click();
      URL.revokeObjectURL(url);
    });
  }

  async function copyText() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  }

  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Share spread card" onClick={(event) => event.stopPropagation()}>
        <canvas ref={canvasRef} width={1200} height={675} />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={download}>Download PNG</button>
          <button type="button" className="btn" onClick={() => void copyText()}>{copied ? "Copied" : "Copy X Post Text"}</button>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
