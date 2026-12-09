import {
  effectivePriceMicroUsd,
  impactFlag,
  impactWithReference,
  MathInputError,
  savingsVersusWorstMicroUsd,
  sharesRankKey,
  signedSpreadBps,
  spreadBps,
} from "./math.ts";

export type FillInput =
  | {
      ok: true;
      id: string;
      outAmount: bigint;
      decimals: number;
      spentMicroUsd: bigint;
      referenceMicroUsd: bigint | null;
      priceImpactPct: string;
    }
  | { ok: false; id: string; error: string };

export type RankedFill = {
  ok: true;
  id: string;
  outAmount: bigint;
  decimals: number;
  effectivePriceMicroUsd: bigint;
  spreadVsBestBps: bigint;
  spreadVsReferenceBps: bigint | null;
  priceImpactPct: string;
  impact: "OK" | "HIGH_IMPACT";
  savingsMicroUsd: bigint;
  best: boolean;
};

export type FillRow = RankedFill | { ok: false; id: string; error: string };

type Ready = Extract<FillInput, { ok: true }> & { key: bigint; effective: bigint; impact: "OK" | "HIGH_IMPACT" };

function prepare(fill: Extract<FillInput, { ok: true }>): Ready | { ok: false; id: string; error: string } {
  try {
    if (fill.outAmount <= 0n) return { ok: false, id: fill.id, error: "Jupiter outAmount is missing" };
    const effective = effectivePriceMicroUsd(fill.spentMicroUsd, fill.outAmount, fill.decimals);
    return { ...fill, key: sharesRankKey(fill.outAmount, fill.decimals), effective, impact: impactFlag(fill.priceImpactPct) };
  } catch (error) {
    const message = error instanceof MathInputError ? error.message : "Jupiter fill is unusable";
    return { ok: false, id: fill.id, error: message };
  }
}

/** Rank liquid fills by shares received. Failures stay error rows and never get a spot fallback. */
export function rankExecutableFills(inputs: FillInput[]): FillRow[] {
  const ready: Ready[] = [];
  const failed: FillRow[] = [];
  for (const input of inputs) {
    if (!input.ok) {
      failed.push({ ok: false, id: input.id, error: input.error });
      continue;
    }
    const prepared = prepare(input);
    if (!prepared.ok) failed.push(prepared);
    else ready.push(prepared);
  }
  ready.sort((a, b) => {
    if (a.key > b.key) return -1;
    if (a.key < b.key) return 1;
    return a.id < b.id ? -1 : 1;
  });
  const best = ready[0];
  const worst = ready[ready.length - 1];
  if (!best || !worst) return failed;
  return [
    ...ready.map((fill) => {
      const spreadVsReferenceBps = fill.referenceMicroUsd === null ? null : signedSpreadBps(fill.referenceMicroUsd, fill.effective);
      return {
        ok: true as const,
        id: fill.id,
        outAmount: fill.outAmount,
        decimals: fill.decimals,
        effectivePriceMicroUsd: fill.effective,
        spreadVsBestBps: fill === best ? 0n : spreadBps(best.effective, fill.effective),
        spreadVsReferenceBps,
        priceImpactPct: fill.priceImpactPct,
        impact: impactWithReference(fill.impact, spreadVsReferenceBps),
        savingsMicroUsd: fill === worst
          ? 0n
          : savingsVersusWorstMicroUsd(fill.outAmount, fill.decimals, fill.effective, worst.outAmount, worst.decimals),
        best: fill === best,
      };
    }),
    ...failed,
  ];
}

export function crossIssuerSpreadBps(rows: FillRow[]): bigint | null {
  const live = rows.filter((row): row is RankedFill => row.ok);
  if (live.length < 2) return null;
  const best = live.find((row) => row.best);
  const worst = live.reduce((left, right) => left.effectivePriceMicroUsd > right.effectivePriceMicroUsd ? left : right);
  if (!best) return null;
  return spreadBps(best.effectivePriceMicroUsd, worst.effectivePriceMicroUsd);
}
