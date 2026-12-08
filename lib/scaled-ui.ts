import { Connection, PublicKey } from "@solana/web3.js";

const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

const ACCOUNT_TYPE_OFFSET = 165;
const TLV_START = 166;
const MINT_ACCOUNT_TYPE = 1;
/** ExtensionType::ScaledUiAmount */
const SCALED_UI_AMOUNT = 25;
const FALLBACK_RPC = "https://api.mainnet-beta.solana.com";

const cache = new Map<string, number>();

function rpcUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  return configured && configured.length > 0 ? configured : FALLBACK_RPC;
}

function readF64(data: Uint8Array, offset: number): number {
  return new DataView(data.buffer, data.byteOffset + offset, 8).getFloat64(0, true);
}

function readI64(data: Uint8Array, offset: number): bigint {
  return new DataView(data.buffer, data.byteOffset + offset, 8).getBigInt64(0, true);
}

function usable(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** Multiplier in force at `nowSec`. Absent or unreadable config is 1. */
export function scaledUiMultiplierFromData(data: Uint8Array, nowSec: number): number {
  if (data.length < TLV_START || data[ACCOUNT_TYPE_OFFSET] !== MINT_ACCOUNT_TYPE) return 1;
  let offset = TLV_START;
  while (offset + 4 <= data.length) {
    const type = (data[offset] ?? 0) + (data[offset + 1] ?? 0) * 256;
    const length = (data[offset + 2] ?? 0) + (data[offset + 3] ?? 0) * 256;
    if (type === 0) break;
    const valueStart = offset + 4;
    const valueEnd = valueStart + length;
    if (valueEnd > data.length) break;
    if (type === SCALED_UI_AMOUNT) {
      return multiplierFromValue(data.subarray(valueStart, valueEnd), nowSec);
    }
    offset = valueEnd;
  }
  return 1;
}

function multiplierFromValue(value: Uint8Array, nowSec: number): number {
  const coption = value.length >= 60 && (value[0] === 0 || value[0] === 1) && value[1] === 0 && value[2] === 0 && value[3] === 0;
  const base = coption ? 36 : 32;
  if (value.length < base + 8) return 1;
  const current = readF64(value, base);
  if (value.length < base + 24) return usable(current);
  const timestamp = readI64(value, base + 8);
  const next = readF64(value, base + 16);
  const inForce = BigInt(Math.floor(nowSec)) >= timestamp ? next : current;
  return usable(inForce);
}

export function rememberScaledUi(mint: string, multiplier: number): void {
  cache.set(mint, usable(multiplier));
}

export function hasScaledUi(mint: string): boolean {
  return cache.has(mint);
}

/** Multiplier already read with the mint account. Unknown mints stay at 1. */
export function cachedScaledUi(mint: string): number {
  return cache.get(mint) ?? 1;
}

/** Cached scaled-UI multiplier for a mint. Classic SPL mints stay at 1. */
export async function scaledUiMultiplier(mint: string): Promise<number> {
  const hit = cache.get(mint);
  if (hit !== undefined) return hit;
  const info = await new Connection(rpcUrl(), "confirmed").getAccountInfo(new PublicKey(mint));
  if (!info) return 1;
  const multiplier = info.owner.equals(TOKEN_2022_PROGRAM_ID)
    ? scaledUiMultiplierFromData(info.data, Date.now() / 1000)
    : 1;
  cache.set(mint, multiplier);
  return multiplier;
}
