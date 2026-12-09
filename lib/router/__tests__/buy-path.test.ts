import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amountMatchesSpent, confirmationFailure } from "../buy-guard.ts";
import { impactWithReference } from "../math.ts";
import { rankExecutableFills } from "../rank.ts";

const spent = 1_000_000_000n;

describe("buy amount guard", () => {
  it("rejects a quote built for a different USD amount", () => {
    assert.equal(amountMatchesSpent("1000", "1000000000"), true);
    assert.equal(amountMatchesSpent("1000.50", "1000500000"), true);
    assert.equal(amountMatchesSpent("100", "1000000000"), false);
    assert.equal(amountMatchesSpent("1000.01", "1000000000"), false);
    assert.equal(amountMatchesSpent("", "1000000000"), false);
    assert.equal(amountMatchesSpent("abc", "1000000000"), false);
    assert.equal(amountMatchesSpent("0", "1000000000"), false);
    assert.equal(amountMatchesSpent("1.0000001", "1000000"), false);
    assert.equal(amountMatchesSpent("1000", "not-micro"), false);
  });
});

describe("swap confirmation", () => {
  it("treats a set err as failure and a null err as confirmed", () => {
    assert.equal(confirmationFailure({ err: null }), null);
    assert.equal(confirmationFailure({ err: "BlockhashNotFound" }), "Transaction failed on chain.");
    assert.equal(confirmationFailure({ err: { InstructionError: [0, "Custom"] } }), "Transaction failed on chain.");
    assert.equal(confirmationFailure(undefined), "Transaction failed on chain.");
    assert.equal(confirmationFailure(null), "Transaction failed on chain.");
  });
});

describe("reference deviation trap", () => {
  it("marks a fill more than 500 bps above the reference as HIGH_IMPACT", () => {
    assert.equal(impactWithReference("OK", null), "OK");
    assert.equal(impactWithReference("OK", 500n), "OK");
    assert.equal(impactWithReference("OK", 501n), "HIGH_IMPACT");
    assert.equal(impactWithReference("OK", -800n), "OK");
    assert.equal(impactWithReference("HIGH_IMPACT", null), "HIGH_IMPACT");

    const rows = rankExecutableFills([
      {
        ok: true,
        id: "fair",
        outAmount: 1_000_000_000n,
        decimals: 8,
        spentMicroUsd: spent,
        referenceMicroUsd: null,
        priceImpactPct: "0",
      },
      {
        ok: true,
        id: "rich",
        outAmount: 909_090_909n,
        decimals: 8,
        spentMicroUsd: spent,
        referenceMicroUsd: 100_000_000n,
        priceImpactPct: "0",
      },
    ]);
    const fair = rows.find((row) => row.ok && row.id === "fair");
    const rich = rows.find((row) => row.ok && row.id === "rich");
    assert.ok(fair?.ok);
    assert.equal(fair.impact, "OK");
    assert.equal(fair.spreadVsReferenceBps, null);
    assert.ok(rich?.ok);
    const richSpread = rich.spreadVsReferenceBps;
    assert.ok(richSpread !== null && richSpread > 500n);
    assert.equal(rich.impact, "HIGH_IMPACT");
    assert.equal(rich.priceImpactPct, "0");
  });
});
