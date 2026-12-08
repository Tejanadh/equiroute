import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { candleWindow, candlesFromPrices } from "../lib/chart-candles.ts";

describe("chart candles", () => {
  it("builds a 15-minute bar from the prints inside it", () => {
    const bucket = 15 * 60 * 1000;
    const start = Math.floor(1_700_000_000_000 / bucket) * bucket;
    const candles = candlesFromPrices([
      { t: start + 600_000, usd: 9 },
      { t: start, usd: 10 },
      { t: start + 300_000, usd: 12 },
      { t: start + bucket, usd: 11 },
    ], bucket);
    assert.deepEqual(candles, [
      { t: start, open: 10, high: 12, low: 9, close: 9 },
      { t: start + bucket, open: 9, high: 11, low: 9, close: 11 },
    ]);
  });

  it("gives a lone print a body from the previous close", () => {
    const candles = candlesFromPrices([
      { t: 0, usd: 10 },
      { t: 60_000, usd: 12 },
    ], 60_000);
    assert.deepEqual(candles, [
      { t: 0, open: 10, high: 10, low: 10, close: 10 },
      { t: 60_000, open: 10, high: 12, low: 10, close: 12 },
    ]);
  });

  it("uses the native print size for a day and a week", () => {
    assert.equal(candleWindow("1").label, "5m");
    assert.equal(candleWindow("7").label, "1h");
    assert.equal(candleWindow("30").ms, 4 * 60 * 60 * 1000);
  });

  it("rejects a bad bucket", () => {
    assert.throws(() => candlesFromPrices([{ t: 1, usd: 1 }], 0), /bucket is missing/);
  });
});
