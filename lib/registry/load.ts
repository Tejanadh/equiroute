import "server-only";

import { coinGeckoGet } from "../coingecko/client.ts";
import { parseSolanaListing, usdToMicro } from "../coingecko/parse.ts";
import { mapPool } from "../pool.ts";
import { fetchOnChainMintDecimals } from "../solana-mints.ts";
import { selectSpotlight, SPOTLIGHT_SYMBOLS } from "./spotlight.ts";
import { classifyToken, groupByTicker, ISSUER_LABEL, type ClassifiedCoin } from "./group.ts";

export type RegistryLeg = {
  issuer: string;
  issuerLabel: string;
  coinId: string;
  mint: string;
  /** On-chain mint decimals, or null when the account could not be read. Never a CoinGecko decimal. */
  decimals: number | null;
  tokenSymbol: string;
  tokenName: string;
  referenceMicroUsd: bigint | null;
};

export type RegistryTicker = {
  symbol: string;
  name: string;
  legs: RegistryLeg[];
};

const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; tickers: RegistryTicker[] } | null = null;
let idCache: { at: number; groups: ClassifiedCoin[][] } | null = null;
let discoverFlight: Promise<ClassifiedCoin[][]> | null = null;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

const ETF_TICKERS = new Set(["SPY", "QQQ"]);

async function marketPage(category: string, page: number): Promise<{ rawCount: number; coins: ClassifiedCoin[] }> {
  const body = await coinGeckoGet("/coins/markets", {
    vs_currency: "usd",
    category,
    order: "market_cap_desc",
    per_page: "250",
    page: String(page),
    sparkline: "false",
  });
  if (!Array.isArray(body)) throw new Error("CoinGecko markets payload was not a list");
  const coins: ClassifiedCoin[] = [];
  for (const row of body) {
    const record = asRecord(row);
    if (!record || typeof record.id !== "string" || typeof record.symbol !== "string" || typeof record.name !== "string") continue;
    const classified = classifyToken(record.name, record.symbol);
    if (!classified) continue;
    coins.push({ coinId: record.id, name: record.name, symbol: record.symbol, ...classified });
  }
  return { rawCount: body.length, coins };
}

async function discoverCached(): Promise<ClassifiedCoin[][]> {
  if (idCache && Date.now() - idCache.at < TTL_MS) return idCache.groups;
  if (!discoverFlight) {
    discoverFlight = discoverIds()
      .then((groups) => {
        idCache = { at: Date.now(), groups };
        return groups;
      })
      .finally(() => {
        discoverFlight = null;
      });
  }
  return discoverFlight;
}

async function stampDecimals(legs: RegistryLeg[]): Promise<RegistryLeg[]> {
  const resolved = await fetchOnChainMintDecimals(legs.map((leg) => leg.mint));
  return legs.map((leg) => ({ ...leg, decimals: resolved.get(leg.mint) ?? null }));
}

async function discoverIds(): Promise<ClassifiedCoin[][]> {
  const found: ClassifiedCoin[] = [];
  for (let page = 1; page <= 8; page += 1) {
    const batch = await marketPage("tokenized-stock", page);
    found.push(...batch.coins);
    if (batch.rawCount < 250) break;
  }
  // SPY and QQQ are tokenized ETFs, not in tokenized-stock. Keep only those two tickers.
  for (let page = 1; page <= 2; page += 1) {
    const batch = await marketPage("tokenized-exchange-traded-funds-etfs", page);
    found.push(...batch.coins.filter((coin) => ETF_TICKERS.has(coin.ticker)));
    const have = new Set(found.filter((coin) => ETF_TICKERS.has(coin.ticker)).map((coin) => coin.ticker));
    if (batch.rawCount < 250 || have.size === ETF_TICKERS.size) break;
  }
  return groupByTicker(found);
}

async function loadLeg(coin: ClassifiedCoin): Promise<RegistryLeg | null> {
  try {
    const listing = parseSolanaListing(await coinGeckoGet(`/coins/${encodeURIComponent(coin.coinId)}`, {
      localization: "false",
      tickers: "false",
      market_data: "true",
      community_data: "false",
      developer_data: "false",
      sparkline: "false",
    }));
    return {
      issuer: coin.issuer,
      issuerLabel: ISSUER_LABEL[coin.issuer],
      coinId: coin.coinId,
      mint: listing.mint,
      decimals: null,
      tokenSymbol: listing.tokenSymbol,
      tokenName: listing.tokenName,
      referenceMicroUsd: usdToMicro(listing.priceUsd),
    };
  } catch {
    return null;
  }
}

type SpotCatalog = {
  symbol: string;
  name: string;
  legs: Array<{
    issuer: string;
    issuerLabel: string;
    coinId: string;
    mint: string;
    decimals: number | null;
    tokenSymbol: string;
    referenceMicroUsd: string | null;
  }>;
};

function previewCatalog(groups: ClassifiedCoin[][]): SpotCatalog[] {
  return groups.flatMap((group) => {
    const first = group[0];
    if (!first) return [];
    return [{
      symbol: first.ticker,
      name: first.name,
      legs: group.map((coin) => ({
        issuer: coin.issuer,
        issuerLabel: ISSUER_LABEL[coin.issuer],
        coinId: coin.coinId,
        mint: "",
        decimals: null as number | null,
        tokenSymbol: coin.symbol,
        referenceMicroUsd: null as string | null,
      })),
    }];
  }).sort((left, right) => (left.symbol < right.symbol ? -1 : 1));
}

async function tickerFromGroup(group: ClassifiedCoin[]): Promise<RegistryTicker | null> {
  const first = group[0];
  if (!first) return null;
  const legs = (await mapPool(group, 4, loadLeg)).filter((leg): leg is RegistryLeg => leg !== null);
  if (legs.length === 0) return null;
  return { symbol: first.ticker, name: first.name, legs };
}

/** Spotlight mints only. The full 80-coin registry is not on the table's critical path. */
export async function loadSpotlightRegistry(): Promise<{ tickers: RegistryTicker[]; catalog: SpotCatalog[] }> {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return {
      tickers: selectSpotlight(cache.tickers),
      catalog: cache.tickers.map((ticker) => ({
        symbol: ticker.symbol,
        name: ticker.name,
        legs: ticker.legs.map((leg) => ({
          issuer: leg.issuer,
          issuerLabel: leg.issuerLabel,
          coinId: leg.coinId,
          mint: leg.mint,
          decimals: leg.decimals,
          tokenSymbol: leg.tokenSymbol,
          referenceMicroUsd: leg.referenceMicroUsd === null ? null : leg.referenceMicroUsd.toString(),
        })),
      })),
    };
  }
  const groups = await discoverCached();
  const wanted = new Set<string>(SPOTLIGHT_SYMBOLS);
  const chosen = groups.filter((group) => {
    const symbol = group[0]?.ticker;
    return symbol !== undefined && wanted.has(symbol);
  });
  const loaded = (await mapPool(chosen, 4, tickerFromGroup)).filter((row): row is RegistryTicker => row !== null);
  try {
    const resolved = await fetchOnChainMintDecimals(loaded.flatMap((ticker) => ticker.legs.map((leg) => leg.mint)));
    for (const ticker of loaded) {
      ticker.legs = ticker.legs.map((leg) => ({ ...leg, decimals: resolved.get(leg.mint) ?? null }));
    }
  } catch {
    for (const ticker of loaded) ticker.legs = ticker.legs.map((leg) => ({ ...leg, decimals: null }));
  }
  return { tickers: selectSpotlight(loaded), catalog: previewCatalog(groups) };
}

export async function loadRegistry(): Promise<RegistryTicker[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.tickers;
  const groups = await discoverCached();
  const tickers: RegistryTicker[] = [];
  for (const group of groups) {
    const legs = (await mapPool(group, 4, loadLeg)).filter((leg): leg is RegistryLeg => leg !== null);
    const issuers = new Set(legs.map((leg) => leg.issuer));
    if (issuers.size < 2) continue;
    const first = group[0];
    if (!first) continue;
    tickers.push({ symbol: first.ticker, name: first.name, legs });
  }
  tickers.sort((a, b) => a.symbol < b.symbol ? -1 : 1);
  try {
    const resolved = await fetchOnChainMintDecimals(tickers.flatMap((ticker) => ticker.legs.map((leg) => leg.mint)));
    for (const ticker of tickers) {
      ticker.legs = ticker.legs.map((leg) => ({ ...leg, decimals: resolved.get(leg.mint) ?? null }));
    }
    cache = { at: Date.now(), tickers };
  } catch {
    for (const ticker of tickers) ticker.legs = ticker.legs.map((leg) => ({ ...leg, decimals: null }));
  }
  return tickers;
}

/** One ticker, without waiting for every other coin's detail call. */
export async function loadTicker(symbol: string): Promise<RegistryTicker | null> {
  const needle = symbol.trim().toUpperCase();
  if (!needle) return null;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.tickers.find((ticker) => ticker.symbol === needle) ?? null;
  const groups = await discoverCached();
  const group = groups.find((rows) => rows[0]?.ticker === needle);
  const first = group?.[0];
  if (!group || !first) return null;
  const legs = (await mapPool(group, 4, loadLeg)).filter((leg): leg is RegistryLeg => leg !== null);
  if (legs.length === 0) return null;
  try {
    return { symbol: first.ticker, name: first.name, legs: await stampDecimals(legs) };
  } catch {
    return { symbol: first.ticker, name: first.name, legs: legs.map((leg) => ({ ...leg, decimals: null })) };
  }
}

export function registryCacheAgeMs(): number | null {
  return cache ? Date.now() - cache.at : null;
}
