import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyToken, groupByTicker } from "../lib/registry/group.ts";

describe("issuer classification", () => {
  it("maps SPY and QQQ xStock and Ondo symbols onto the underlying", () => {
    assert.deepEqual(classifyToken("SP500 xStock", "spyx"), { issuer: "xstocks", ticker: "SPY" });
    assert.deepEqual(classifyToken("Nasdaq xStock", "qqqx"), { issuer: "xstocks", ticker: "QQQ" });
    assert.deepEqual(classifyToken("SPDR S&P 500 ETF (Ondo Tokenized ETF)", "spyon"), { issuer: "ondo", ticker: "SPY" });
    assert.deepEqual(classifyToken("Invesco QQQ ETF (Ondo Tokenized ETF)", "qqqon"), { issuer: "ondo", ticker: "QQQ" });
  });

  it("keeps a ticker once two issuers exist", () => {
    const groups = groupByTicker([
      { coinId: "sp500-xstock", issuer: "xstocks", ticker: "SPY", name: "SP500 xStock", symbol: "spyx" },
      { coinId: "spdr-s-p-500-etf-ondo-tokenized-etf", issuer: "ondo", ticker: "SPY", name: "SPDR", symbol: "spyon" },
    ]);
    assert.equal(groups.length, 1);
    assert.equal(groups[0]?.[0]?.ticker, "SPY");
  });
});
