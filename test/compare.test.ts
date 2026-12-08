import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildQuote } from "../lib/router/compare.ts";

const xMint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const ondoMint = "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo";

function coin(name: string, symbol: string, mint: string, decimals: number, usd: number) {
  return {
    name,
    symbol,
    detail_platforms: { solana: { decimal_place: decimals, contract_address: mint } },
    market_data: { current_price: { usd } },
  };
}

describe("buildQuote", () => {
  it("ranks the cheaper issuer and leaves a failed leg as an error", () => {
    const quote = buildQuote({
      symbol: "NVDA",
      name: "NVIDIA",
      budgetMicroUsd: 1_000_000_000n,
      legs: [
        { issuer: "xstocks", coinId: "nvidia-xstock", body: coin("NVIDIA xStock", "nvdax", xMint, 8, 100) },
        { issuer: "ondo", coinId: "nvidia-ondo-tokenized-stock", body: coin("NVIDIA Ondo", "nvdaon", ondoMint, 9, 101) },
        { issuer: "xstocks", coinId: "missing", error: "CoinGecko HTTP 404" },
      ],
    });
    const [best, other, failed] = quote.legs;
    assert.ok(best?.ok && best.best && best.mint === xMint);
    assert.equal(best.spreadBps, "0");
    assert.equal(best.savingsMicroUsd, "0");
    assert.ok(other?.ok && !other.best);
    assert.equal(other.spreadBps, "100");
    assert.ok(BigInt(other.savingsMicroUsd) > 0n);
    assert.ok(failed && !failed.ok && failed.error === "CoinGecko HTTP 404");
    assert.equal(quote.comparison, "ranked");
  });

  it("does not invent a listing when the payload has no price", () => {
    const quote = buildQuote({
      symbol: "NVDA",
      name: "NVIDIA",
      budgetMicroUsd: 1_000_000n,
      legs: [{
        issuer: "ondo",
        coinId: "nvidia-ondo-tokenized-stock",
        body: { name: "NVIDIA", symbol: "nvdaon", detail_platforms: { ethereum: {} } },
      }],
    });
    assert.equal(quote.comparison, "none");
    assert.equal(quote.legs[0]?.ok, false);
  });
});
