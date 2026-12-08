import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summarizeLiquid } from "../math.ts";

describe("liquid spread versus high-impact traps", () => {
  it("ignores HIGH_IMPACT rows in liquidSpreadBps and keeps them on worstTrap", () => {
    const summary = summarizeLiquid([
      {
        impact: "OK",
        effectiveMicroUsd: 100_000_000n,
        outAmount: 10n,
        decimals: 0,
        priceImpactPct: "0.01",
        issuer: "xstocks",
        issuerLabel: "xStocks",
        referenceMicroUsd: 100_000_000n,
      },
      {
        impact: "OK",
        effectiveMicroUsd: 110_000_000n,
        outAmount: 9n,
        decimals: 0,
        priceImpactPct: "0.02",
        issuer: "backpack",
        issuerLabel: "Backpack",
        referenceMicroUsd: 100_000_000n,
      },
      {
        impact: "HIGH_IMPACT",
        effectiveMicroUsd: 400_000_000n,
        outAmount: 2n,
        decimals: 0,
        priceImpactPct: "0.25",
        issuer: "ondo",
        issuerLabel: "Ondo",
        referenceMicroUsd: 100_000_000n,
      },
    ]);
    assert.equal(summary.liquidSpreadBps, 1000n);
    assert.equal(summary.liquidSavingsMicroUsd, 100_000_000n);
    assert.equal(summary.bestLiquid?.issuer, "xstocks");
    assert.equal(summary.worstLiquid?.issuer, "backpack");
    assert.equal(summary.worstTrap?.issuer, "ondo");
    assert.equal(summary.worstTrap?.effectiveMicroUsd, 400_000_000n);
    assert.equal(summary.worstTrap?.priceImpactPct, "0.25");
  });

  it("does not invent a liquid spread from a trap alone", () => {
    const summary = summarizeLiquid([
      {
        impact: "HIGH_IMPACT",
        effectiveMicroUsd: 465_000_000n,
        outAmount: 2n,
        decimals: 0,
        priceImpactPct: "0.08",
        issuer: "ondo",
        issuerLabel: "Ondo",
        referenceMicroUsd: null,
      },
    ]);
    assert.equal(summary.liquidSpreadBps, null);
    assert.equal(summary.liquidSavingsMicroUsd, null);
    assert.equal(summary.bestLiquid, null);
    assert.equal(summary.worstTrap?.issuerLabel, "Ondo");
  });
});
