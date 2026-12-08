import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { selectSpotlight, MAX_SCANNER_JUPITER_CALLS } from "../lib/registry/spotlight.ts";
import { decimalsForQuote, mintDecimalsFromAccountData } from "../lib/solana-mints.ts";

function mintData(decimals: number, length = 82): Uint8Array {
  const data = new Uint8Array(length);
  data[44] = decimals;
  return data;
}

describe("on-chain mint decimals", () => {
  it("reads the u8 at byte 44 for SPL and Token-2022 mint accounts", () => {
    assert.equal(mintDecimalsFromAccountData(mintData(8)), 8);
    assert.equal(mintDecimalsFromAccountData(mintData(9, 165)), 9);
    assert.equal(mintDecimalsFromAccountData(mintData(0)), 0);
  });

  it("rejects unverified account data and does not keep a metadata decimal", () => {
    const metadataDecimals = 18;
    assert.equal(mintDecimalsFromAccountData(null), null);
    assert.equal(mintDecimalsFromAccountData(undefined), null);
    assert.equal(mintDecimalsFromAccountData(new Uint8Array(81)), null);
    assert.throws(() => decimalsForQuote(null), /MISSING_ONCHAIN_MINT/);
    assert.throws(() => decimalsForQuote(undefined), /MISSING_ONCHAIN_MINT/);
    assert.throws(() => decimalsForQuote(mintDecimalsFromAccountData(new Uint8Array(44))), /MISSING_ONCHAIN_MINT/);
    assert.equal(decimalsForQuote(mintDecimalsFromAccountData(mintData(8))), 8);
    assert.notEqual(decimalsForQuote(mintDecimalsFromAccountData(mintData(8))), metadataDecimals);
  });
});

describe("scanner spotlight cap", () => {
  it("keeps prioritized names and stays within 25 Jupiter calls", () => {
    const tickers = ["NVDA", "TSLA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "COIN", "MSTR", "AMD", "ZZZ"].map(
      (symbol) => ({ symbol, legs: [{}, {}, {}] }),
    );
    const picked = selectSpotlight(tickers);
    const calls = picked.reduce((sum, ticker) => sum + ticker.legs.length, 0);
    assert.ok(calls <= MAX_SCANNER_JUPITER_CALLS);
    assert.equal(picked[0]?.symbol, "NVDA");
    assert.equal(picked.some((ticker) => ticker.symbol === "AMD"), false);
    assert.equal(picked.some((ticker) => ticker.symbol === "ZZZ"), false);
  });
});
