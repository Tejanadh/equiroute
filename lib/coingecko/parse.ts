const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type SolanaListing = {
  tokenName: string;
  tokenSymbol: string;
  mint: string;
  decimals: number;
  priceUsd: number;
};

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function parseSolanaListing(body: unknown): SolanaListing {
  const root = record(body);
  if (!root) throw new Error("CoinGecko payload was not an object");

  const detail = record(root.detail_platforms);
  const solana = detail ? record(detail.solana) : null;
  if (!solana) throw new Error("CoinGecko did not return a Solana platform");

  const mint = solana.contract_address;
  const decimals = solana.decimal_place;
  if (typeof mint !== "string" || !MINT_RE.test(mint)) {
    throw new Error("CoinGecko Solana mint is missing");
  }
  if (typeof decimals !== "number" || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("CoinGecko Solana decimals are missing");
  }

  const market = record(root.market_data);
  const prices = market ? record(market.current_price) : null;
  const priceUsd = prices?.usd;
  if (typeof priceUsd !== "number" || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    throw new Error("CoinGecko USD price is missing");
  }

  const tokenName = root.name;
  const tokenSymbol = root.symbol;
  if (typeof tokenName !== "string" || tokenName.length === 0) {
    throw new Error("CoinGecko coin name is missing");
  }
  if (typeof tokenSymbol !== "string" || tokenSymbol.length === 0) {
    throw new Error("CoinGecko coin symbol is missing");
  }

  return { tokenName, tokenSymbol: tokenSymbol.toUpperCase(), mint, decimals, priceUsd };
}

/** Quantize a positive USD number to micro-USD once, at the API boundary. */
export function usdToMicro(usd: number): bigint {
  if (!Number.isFinite(usd) || usd <= 0) throw new Error("CoinGecko USD price is missing");
  const micro = Math.round(usd * 1_000_000);
  if (!Number.isSafeInteger(micro) || micro <= 0) throw new Error("CoinGecko USD price is out of range");
  return BigInt(micro);
}
