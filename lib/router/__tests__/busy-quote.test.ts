import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUSY_QUOTE, rejectBusySwap, releaseDeskQuote } from "../busy.ts";

describe("partial Jupiter quote", () => {
  it("does not crown the remaining leg when another issuer is busy", () => {
    const released = releaseDeskQuote({
      bestLiquid: { issuer: "xstocks", issuerLabel: "xStocks" },
      legs: [
        { ok: true, issuer: "xstocks", best: true, error: undefined },
        { ok: false, issuer: "backpack", error: "Jupiter is busy. Try this quote again in a few seconds." },
        { ok: false, issuer: "ondo", error: "Jupiter HTTP 429" },
      ],
    });
    assert.equal("bestLiquid" in released, false);
    if ("bestLiquid" in released) assert.fail("a busy leg still named a best issuer");
    assert.equal(released.ok, false);
    assert.equal(released.error, BUSY_QUOTE);
    assert.equal(rejectBusySwap([
      { ok: true, issuer: "xstocks" },
      { ok: false, error: BUSY_QUOTE },
    ]), BUSY_QUOTE);
  });

  it("still ranks when the other leg is a real miss", () => {
    const released = releaseDeskQuote({
      bestLiquid: { issuer: "xstocks", issuerLabel: "xStocks" },
      legs: [
        { ok: true, issuer: "xstocks", best: true },
        { ok: false, issuer: "ondo", error: "NO_ROUTE" },
        { ok: false, issuer: "backpack", error: "MISSING_ONCHAIN_MINT" },
      ],
    });
    assert.equal("error" in released, false);
    if ("bestLiquid" in released && released.bestLiquid && typeof released.bestLiquid === "object") {
      assert.equal((released.bestLiquid as { issuer: string }).issuer, "xstocks");
    } else {
      assert.fail("expected a ranked winner");
    }
    assert.equal(rejectBusySwap([{ ok: false, error: "NO_ROUTE" }]), null);
  });
});
