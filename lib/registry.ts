import "server-only";

import { PublicKey } from "@solana/web3.js";
import { loadTicker } from "./registry/load.ts";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** Token-2022 program. ATA seeds must use this, not the classic Token program. */
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

export type IssuerMint = {
  issuer: string;
  /** Display symbol of this mint. Quotes resolve `mint`, never this string. */
  ticker: string;
  mint: string;
  decimals: number | null;
  coinId: string;
  referenceMicroUsd: bigint | null;
};

/**
 * Issuer mints for one stock, loaded from the live registry.
 * Returns null when the symbol is not in the catalog.
 */
export async function REGISTRY(symbol: string): Promise<IssuerMint[] | null> {
  const loaded = await loadTicker(symbol);
  if (!loaded || loaded.legs.length === 0) return null;
  return loaded.legs.map((leg) => ({
    issuer: leg.issuer,
    ticker: leg.tokenSymbol,
    mint: leg.mint,
    decimals: leg.decimals,
    coinId: leg.coinId,
    referenceMicroUsd: leg.referenceMicroUsd,
  }));
}

/** Associated token account for a Token-2022 mint. */
export function token2022Ata(owner: PublicKey, mint: PublicKey): PublicKey {
  const [address] = PublicKey.findProgramAddressSync(
    [owner.toBytes(), TOKEN_2022_PROGRAM_ID.toBytes(), mint.toBytes()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );
  return address;
}
