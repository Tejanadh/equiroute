# EquiRoute

Solana execution terminal for tokenized stocks. It ranks live Jupiter routes across issuers (xStocks, Ondo, Backpack, PreStocks) and keeps CoinGecko as the reference, not as a fallback quote.

A missing Jupiter route stays an error. A high-impact fill is labeled a trap and is left out of the liquid spread.

Live desk: https://equiroute-lilac.vercel.app

## Quickstart

```bash
cd equiroute
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Put keys only in `.env.local` (mode `600`). Do not prefix them with `NEXT_PUBLIC_`.

`.env.example`:

```bash
# Server-only. Never prefix with NEXT_PUBLIC_.
COINGECKO_PRO_API_KEY=
JUPITER_API_KEY=
# Leave both empty to omit platform fees. If the fee account is set, bps is required.
JUPITER_FEE_ACCOUNT=
JUPITER_PLATFORM_FEE_BPS=
# Public RPC only. Do not put a private key here.
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

| Variable | Role |
| --- | --- |
| `COINGECKO_PRO_API_KEY` | Server-only. Sent as `x-cg-pro-api-key` to `https://pro-api.coingecko.com/api/v3`. |
| `JUPITER_API_KEY` | Optional. Server-only. Sent as `x-api-key`. Empty uses the keyless 20 req/min tier. |
| `JUPITER_FEE_ACCOUNT` | Optional Solana fee-token account. Omit to send no platform fee. |
| `JUPITER_PLATFORM_FEE_BPS` | Required integer `0`–`10000` when the fee account is set. Never invented. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Public RPC for mint decimals and wallet confirmation. Default mainnet-beta. |

Checks:

```bash
npx tsc --noEmit
npm test
npm run build
npm run check:secrets
```

## How CoinGecko API is Used

Pro base URL: `https://pro-api.coingecko.com/api/v3`. The key stays on the server. Failed calls return an explicit error. Prices, mints, decimals, and chart points are never filled in.

| Endpoint | Use |
| --- | --- |
| `GET /rwas/list` | Map a ticker symbol (`NVDA`) to the RWA id (`nvidia`). Stock rows win over a same-symbol ETF. Cached 10 minutes. |
| `GET /rwas/{id}/market_chart?vs_currency=usd&days=1\|7\|30` | `tokenized_prices` (`[unixMs, usd]`) for the chart. Cached 10 minutes. KLineChart draws 5-minute bars (1 day), 1-hour bars (7 days), and 4-hour bars (30 days). A bar with one print uses the previous close as its open. High and low never leave the prints in that bar. This is the aggregated onchain tokenized market, not the offchain stock print. |

Issuer mints and the spot reference used next to a Jupiter fill still come from `GET /coins/{id}` (`detail_platforms.solana` and `market_data.current_price.usd`). The scanner discovers stocks with `GET /coins/markets?category=tokenized-stock`. SPY and QQQ come from `category=tokenized-exchange-traded-funds-etfs`; other ETFs are not added. On-chain decimals replace CoinGecko's `decimal_place` before any share math. The desk applies the Token-2022 scaled UI multiplier when ranking a fill.

Attribution sits under the chart and on the share card: [CoinGecko API](https://www.coingecko.com/en/api). Data is displayed as "Powered by CoinGecko API".

## How Solana is Used

Mint decimals are read on chain, not from metadata. `Connection.getMultipleAccountsInfo` loads accounts in batches of 100 against `NEXT_PUBLIC_SOLANA_RPC_URL`. SPL Token and Token-2022 mints share an 82-byte base; decimals are the `u8` at byte 44 when `data.length >= 82`. Resolved values are cached for the process. If the account does not resolve, that issuer is `MISSING_ONCHAIN_MINT` and is not quoted.

Executable routes use Jupiter Swap v1:

- `GET https://api.jup.ag/swap/v1/quote` with `instructionVersion=V2`, `slippageBps=50`, and `restrictIntermediateTokens=true`.
- `platformFeeBps` is sent only when `JUPITER_FEE_ACCOUNT` is set, and the same account is passed as `feeAccount` on `POST /swap/v1/swap`.
- Quotes stay inside a minute budget of 20 calls without a key and 45 with one. Four of those calls are reserved for the desk, so a scanner pass cannot hold a quote for the rest of the minute. A desk quote that still cannot start within 3 seconds returns instead of waiting. HTTP 400 is `NO_ROUTE`. The scanner quotes a spotlight of at most 25 calls.
- The browser deserializes the versioned transaction and signs it with Phantom or Solflare. EquiRoute does not hold a signing key.

## Screenshots

![Terminal overview](docs/screenshots/01-terminal.png)

![Execution router and 7-day reference](docs/screenshots/02-router-chart.png)

![Liquid spread scanner](docs/screenshots/03-scanner.png)

![Share card](docs/screenshots/04-share-card.png)
