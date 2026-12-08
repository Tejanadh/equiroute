import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { impactFlag, uiAtoms } from "../math.ts";
import { crossIssuerSpreadBps, rankExecutableFills } from "../rank.ts";

const spent = 1_000_000_000n;

describe("executable outAmount ranking", () => {
  it("ranks mixed 8 and 9 decimal mints by shares, not raw atoms", () => {
    const rows = rankExecutableFills([
      {
        ok: true,
        id: "ondo",
        outAmount: 9_000_000_000n,
        decimals: 9,
        spentMicroUsd: spent,
        referenceMicroUsd: 100_000_000n,
        priceImpactPct: "0.025",
      },
      {
        ok: true,
        id: "xstocks",
        outAmount: 1_000_000_000n,
        decimals: 8,
        spentMicroUsd: spent,
        referenceMicroUsd: 100_000_000n,
        priceImpactPct: "0.01",
      },
    ]);
    const [best, other] = rows;
    assert.ok(best?.ok && best.best && best.id === "xstocks");
    assert.equal(best.effectivePriceMicroUsd, 100_000_000n);
    assert.equal(best.spreadVsBestBps, 0n);
    assert.equal(best.impact, "OK");
    assert.equal(best.savingsMicroUsd, 100_000_000n);
    assert.ok(other?.ok && !other.best && other.id === "ondo");
    assert.equal(other.decimals, 9);
    assert.equal(other.effectivePriceMicroUsd, 111_111_111n);
    assert.equal(other.spreadVsBestBps, 1111n);
    assert.equal(other.spreadVsReferenceBps, 1111n);
    assert.equal(other.impact, "HIGH_IMPACT");
    assert.equal(other.savingsMicroUsd, 0n);
    assert.equal(crossIssuerSpreadBps(rows), 1111n);
  });

  it("lets a scaled-UI multiplier outrank a larger raw fill", () => {
    const rawBackpack = 1_000_000_000n;
    const rawX = 996_000_000n;
    const backpack = uiAtoms(rawBackpack, 1);
    const xstocks = uiAtoms(rawX, 1.0075);
    assert.equal(backpack, rawBackpack);
    assert.ok(xstocks > backpack);
    const rows = rankExecutableFills([
      { ok: true, id: "backpack", outAmount: backpack, decimals: 8, spentMicroUsd: spent, referenceMicroUsd: null, priceImpactPct: "0" },
      { ok: true, id: "xstocks", outAmount: xstocks, decimals: 8, spentMicroUsd: spent, referenceMicroUsd: null, priceImpactPct: "0" },
    ]);
    assert.ok(rows[0]?.ok && rows[0].id === "xstocks" && rows[0].best);
    assert.ok(rows[1]?.ok && rows[1].id === "backpack" && !rows[1].best);
    assert.ok(rows[0].effectivePriceMicroUsd < rows[1].effectivePriceMicroUsd);
  });

  it("flags price impact only above 2%", () => {
    assert.equal(impactFlag("0.02"), "OK");
    assert.equal(impactFlag("0.020000"), "OK");
    assert.equal(impactFlag("0.020001"), "HIGH_IMPACT");
    assert.equal(impactFlag("2"), "HIGH_IMPACT");
    assert.equal(impactFlag("-0.05"), "OK");
  });

  it("keeps a failed issuer as an error row and does not invent an outAmount", () => {
    const rows = rankExecutableFills([
      {
        ok: true,
        id: "xstocks",
        outAmount: 1_000_000_000n,
        decimals: 8,
        spentMicroUsd: spent,
        referenceMicroUsd: null,
        priceImpactPct: "0",
      },
      { ok: false, id: "ondo", error: "Jupiter returned no route" },
    ]);
    assert.equal(rows.length, 2);
    assert.ok(rows[0]?.ok && rows[0].best);
    assert.equal(rows[0].spreadVsReferenceBps, null);
    assert.equal(rows[0].savingsMicroUsd, 0n);
    const failed = rows[1];
    assert.ok(failed && !failed.ok);
    assert.equal(failed.error, "Jupiter returned no route");
    assert.equal("outAmount" in failed, false);
    assert.equal(crossIssuerSpreadBps(rows), null);
  });
});
