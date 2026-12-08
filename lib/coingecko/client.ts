import "server-only";

export const COINGECKO_PRO_BASE = "https://pro-api.coingecko.com/api/v3";

export class CoinGeckoError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
  }
}

function apiKey(): string {
  const key = process.env.COINGECKO_PRO_API_KEY?.trim() || process.env.CG_PRO_API_KEY?.trim();
  if (!key) throw new CoinGeckoError(0, "COINGECKO_PRO_API_KEY is not set");
  return key;
}

export async function coinGeckoGet(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const url = new URL(`${COINGECKO_PRO_BASE}${path}`);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey(),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new CoinGeckoError(0, "CoinGecko network error");
  }
  if (!response.ok) {
    throw new CoinGeckoError(response.status, `CoinGecko HTTP ${response.status}`);
  }
  try {
    return await response.json() as unknown;
  } catch {
    throw new CoinGeckoError(response.status, "CoinGecko returned a non-JSON body");
  }
}

export function fetchCoin(coinId: string): Promise<unknown> {
  return coinGeckoGet(`/coins/${encodeURIComponent(coinId)}`, {
    localization: "false",
    tickers: "false",
    market_data: "true",
    community_data: "false",
    developer_data: "false",
    sparkline: "false",
  });
}

export async function pingCoinGecko(): Promise<string> {
  const body = await coinGeckoGet("/ping");
  if (typeof body !== "object" || body === null || !("gecko_says" in body)) {
    throw new CoinGeckoError(0, "CoinGecko ping payload was unexpected");
  }
  const says = body.gecko_says;
  if (typeof says !== "string" || says.length === 0) {
    throw new CoinGeckoError(0, "CoinGecko ping payload was unexpected");
  }
  return says;
}
