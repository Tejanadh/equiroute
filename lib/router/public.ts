export type PublicLeg = {
  ok: boolean;
  id: string;
  issuer: string;
  issuerLabel: string;
  coinId: string;
  mint: string | null;
  error?: string;
  status?: string;
  outAmount?: string;
  decimals?: number;
  effectivePriceMicroUsd?: string;
  spreadVsBestBps?: string;
  spreadVsReferenceBps?: string | null;
  priceImpactPct?: string;
  impact?: "OK" | "HIGH_IMPACT";
  savingsMicroUsd?: string;
  best?: boolean;
  quoteResponse?: Record<string, unknown>;
};

export type LiquidPartyJson = {
  issuer: string;
  issuerLabel: string;
  effectivePriceMicroUsd: string;
  referenceMicroUsd: string | null;
};

export type WorstTrapJson = {
  issuer: string;
  issuerLabel: string;
  effectivePriceMicroUsd: string;
  priceImpactPct: string;
};

export type PublicQuote = {
  ok: true;
  symbol: string;
  name: string;
  spentMicroUsd: string;
  quotedAt?: string;
  spreadBps: string | null;
  liquidSpreadBps: string | null;
  liquidSavingsMicroUsd: string | null;
  bestLiquid: LiquidPartyJson | null;
  worstLiquid: LiquidPartyJson | null;
  worstTrap: WorstTrapJson | null;
  legs: PublicLeg[];
};

export type CatalogLeg = {
  issuer: string;
  issuerLabel: string;
  coinId: string;
  mint: string;
  decimals: number | null;
  tokenSymbol: string;
  referenceMicroUsd: string | null;
};

export type CatalogTicker = {
  symbol: string;
  name: string;
  legs: CatalogLeg[];
};

export type ScanBody = {
  ok: true;
  sizeUsd: string;
  quotedAt: string;
  stale: boolean;
  pending?: boolean;
  tickers: PublicQuote[];
  catalog: CatalogTicker[];
};

export function isPublicQuote(value: unknown): value is PublicQuote {
  return typeof value === "object" && value !== null && "ok" in value && value.ok === true && "legs" in value;
}
