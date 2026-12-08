import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSolanaListing, usdToMicro } from "../lib/coingecko/parse.ts";

const mint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";

function body(overrides: Record<string, unknown> = {}) {
  return {
    name: "NVIDIA xStock",
    symbol: "nvdax",
    detail_platforms: {
      solana: { decimal_place: 8, contract_address: mint },
    },
    market_data: { current_price: { usd: 133.4 } },
    ...overrides,
  };
}

describe("coingecko parse", () => {
  it("reads mint, decimals, and price from the payload", () => {
    const listing = parseSolanaListing(body());
    assert.equal(listing.mint, mint);
    assert.equal(listing.decimals, 8);
    assert.equal(listing.tokenSymbol, "NVDAX");
    assert.equal(usdToMicro(listing.priceUsd), 133_400_000n);
  });

  it("refuses a payload with no solana mint or price", () => {
    assert.throws(() => parseSolanaListing(body({ detail_platforms: {} })), /Solana platform/);
    assert.throws(() => parseSolanaListing(body({
      detail_platforms: { solana: { decimal_place: 8, contract_address: "not-a-mint" } },
    })), /mint/);
    assert.throws(() => parseSolanaListing(body({
      detail_platforms: { solana: { contract_address: mint } },
    })), /decimals/);
    assert.throws(() => parseSolanaListing(body({
      market_data: { current_price: { usd: null } },
    })), /price/);
  });
});
