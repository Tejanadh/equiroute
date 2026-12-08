import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chartDays, parseTokenizedPrices, rwaIdForSymbol, summarizeChart } from "../lib/coingecko/rwa.ts";

describe("RWA reference chart", () => {
  it("picks the stock id when a symbol also matches an ETF", () => {
    const list = [
      { id: "graniteshares-2x-long-nvda-daily-etf", symbol: "nvdl", name: "2x NVDA", asset_type: "etf" },
      { id: "nvidia", symbol: "nvda", name: "Nvidia", asset_type: "stock" },
    ];
    assert.equal(rwaIdForSymbol(list, "nvda"), "nvidia");
    assert.equal(rwaIdForSymbol(list, "NVDL"), "graniteshares-2x-long-nvda-daily-etf");
    assert.equal(rwaIdForSymbol(list, "MSFT"), null);
    assert.equal(rwaIdForSymbol({}, "NVDA"), null);
  });

  it("reads tokenized prices and rejects a payload that cannot draw a line", () => {
    const points = parseTokenizedPrices({
      tokenized_prices: [[1_700_000_000_000, 100.5], [1_700_003_600_000, 0], [1_700_007_200_000, 101.25]],
    });
    assert.deepEqual(points, [
      { t: 1_700_000_000_000, usd: 100.5 },
      { t: 1_700_007_200_000, usd: 101.25 },
    ]);
    assert.throws(() => parseTokenizedPrices({ prices: [[1, 2], [2, 3]] }), /prices are missing/);
    assert.throws(() => parseTokenizedPrices({ tokenized_prices: [[1, 10]] }), /prices are missing/);
    assert.throws(() => parseTokenizedPrices(null), /prices are missing/);
  });

  it("summarizes a real series and accepts only 1, 7, or 30 day windows", () => {
    const summary = summarizeChart([
      { t: 1, usd: 100 },
      { t: 2, usd: 110 },
      { t: 3, usd: 90 },
    ]);
    assert.equal(summary.high, 110);
    assert.equal(summary.low, 90);
    assert.equal(summary.changePct, -10);
    assert.equal(chartDays(null), "7");
    assert.equal(chartDays("30"), "30");
    assert.equal(chartDays("14"), null);
  });
});
