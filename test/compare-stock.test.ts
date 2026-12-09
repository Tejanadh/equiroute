import assert from "node:assert/strict";
import test from "node:test";
import { filterRoutes, median, savingsUsd } from "../lib/compare-filter.ts";
import { scaledUiMultiplierFromData } from "../lib/scaled-ui.ts";

function tlvMint(multiplier: number, timestamp: bigint, next: number): Uint8Array {
  const data = new Uint8Array(166 + 4 + 56);
  data[165] = 1;
  data[166] = 25;
  data[167] = 0;
  data[168] = 56;
  data[169] = 0;
  const value = 166 + 4 + 32;
  new DataView(data.buffer).setFloat64(value, multiplier, true);
  new DataView(data.buffer).setBigInt64(value + 8, timestamp, true);
  new DataView(data.buffer).setFloat64(value + 16, next, true);
  return data;
}

test("scaled UI multiplier uses the in-force value and defaults to 1", () => {
  const future = tlvMint(1.5, 4_000_000_000n, 9);
  assert.equal(scaledUiMultiplierFromData(future, 1_700_000_000), 1.5);
  const live = tlvMint(1.5, 1n, 2);
  assert.equal(scaledUiMultiplierFromData(live, 1_700_000_000), 2);
  assert.equal(scaledUiMultiplierFromData(new Uint8Array(82), 0), 1);
});

test("sanity filter drops a route more than 3% off the median or the reference", () => {
  const routes = [
    { issuer: "xstocks", ticker: "NVDAx", mint: "mint-a", outAmount: 7.4, effectivePrice: 135 },
    { issuer: "backpack", ticker: "NVDA", mint: "mint-b", outAmount: 7.5, effectivePrice: 133.2 },
    { issuer: "ondo", ticker: "NVDAON", mint: "mint-c", outAmount: 2, effectivePrice: 500 },
  ];
  const { kept, dropped } = filterRoutes(routes, 134);
  assert.deepEqual(kept.map((route) => route.issuer), ["backpack", "xstocks"]);
  assert.equal(dropped.length, 1);
  assert.equal(dropped[0]?.issuer, "ondo");
  assert.match(dropped[0]?.reason ?? "", /median/);
  assert.match(dropped[0]?.reason ?? "", /CoinGecko/);
  const best = kept[0];
  const worst = kept[1];
  assert.ok(best && worst);
  assert.equal(savingsUsd(best, worst), (135 - 133.2) * 7.5);
  assert.equal(median([500, 133.2, 135]), 135);
});

test("two routes skip the median band and still apply the reference", () => {
  const across = [
    { issuer: "xstocks", ticker: "SKHYx", mint: "mint-a", outAmount: 4, effectivePrice: 100 },
    { issuer: "backpack", ticker: "SKHY", mint: "mint-b", outAmount: 7.8, effectivePrice: 110 },
  ];
  const open = filterRoutes(across, null);
  assert.equal(open.dropped.length, 0);
  assert.deepEqual(open.kept.map((route) => route.issuer), ["xstocks", "backpack"]);

  const skhy = [
    { issuer: "xstocks", ticker: "SKHYx", mint: "mint-a", outAmount: 4, effectivePrice: 249 },
    { issuer: "backpack", ticker: "SKHY", mint: "mint-b", outAmount: 7.8, effectivePrice: 127.4 },
  ];
  const filtered = filterRoutes(skhy, 127);
  assert.deepEqual(filtered.kept.map((route) => route.issuer), ["backpack"]);
  assert.equal(filtered.dropped[0]?.issuer, "xstocks");
  assert.match(filtered.dropped[0]?.reason ?? "", /CoinGecko/);
  assert.doesNotMatch(filtered.dropped[0]?.reason ?? "", /median/);
});
