import { hasScaledUi, rememberScaledUi, scaledUiMultiplierFromData } from "./scaled-ui.ts";
import { Connection, PublicKey } from "@solana/web3.js";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BATCH = 100;
const FALLBACK_RPC = "https://api.mainnet-beta.solana.com";

/** Mint decimals are immutable, so a resolved value stays for the life of the process. */
const decimalsCache = new Map<string, number>();

/**
 * SPL Token and Token-2022 mint accounts share an 82-byte base.
 * Decimals is the u8 at offset 44. Shorter data is not a mint.
 */
export function mintDecimalsFromAccountData(data: Uint8Array | null | undefined): number | null {
  if (!data || data.length < 82) return null;
  const decimals = data[44];
  if (decimals === undefined) return null;
  return decimals;
}

/** Use only a resolved on-chain decimal. Never substitute a metadata value. */
export function decimalsForQuote(onChain: number | null | undefined): number {
  if (onChain === null || onChain === undefined || !Number.isInteger(onChain) || onChain < 0 || onChain > 255) {
    throw new Error("MISSING_ONCHAIN_MINT");
  }
  return onChain;
}

function rpcUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  return configured && configured.length > 0 ? configured : FALLBACK_RPC;
}

export async function fetchOnChainMintDecimals(mints: string[]): Promise<Map<string, number>> {
  const unique = [...new Set(mints)];
  const pending = unique.filter((mint) => MINT_RE.test(mint) && (!decimalsCache.has(mint) || !hasScaledUi(mint)));
  if (pending.length > 0) {
    const connection = new Connection(rpcUrl(), "confirmed");
    for (let offset = 0; offset < pending.length; offset += BATCH) {
      const batch = pending.slice(offset, offset + BATCH);
      const infos = await connection.getMultipleAccountsInfo(batch.map((mint) => new PublicKey(mint)));
      for (let index = 0; index < batch.length; index += 1) {
        const mint = batch[index];
        if (!mint) continue;
        const data = infos[index]?.data ?? null;
        const decimals = mintDecimalsFromAccountData(data);
        if (decimals === null) continue;
        decimalsCache.set(mint, decimals);
        rememberScaledUi(mint, data ? scaledUiMultiplierFromData(data, Date.now() / 1000) : 1);
      }
    }
  }
  const resolved = new Map<string, number>();
  for (const mint of unique) {
    const decimals = decimalsCache.get(mint);
    if (decimals !== undefined) resolved.set(mint, decimals);
  }
  return resolved;
}
