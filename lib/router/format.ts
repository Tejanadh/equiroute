import { MICRO_USD } from "./math.ts";

export function formatUsdFromMicro(micro: string): string {
  const value = BigInt(micro);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / MICRO_USD;
  const fracRaw = (abs % MICRO_USD).toString().padStart(6, "0").replace(/0+$/, "");
  const frac = fracRaw.length < 2 ? fracRaw.padEnd(2, "0") : fracRaw;
  return `${negative ? "-" : ""}$${whole.toString()}.${frac}`;
}

export function formatAtoms(atoms: string, decimals: number): string {
  const value = BigInt(atoms);
  if (decimals === 0) return value.toString();
  const scale = 10n ** BigInt(decimals);
  const whole = value / scale;
  const frac = (value % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole.toString()}.${frac}` : whole.toString();
}

export function formatBps(bps: string): string {
  const value = BigInt(bps);
  const sign = value > 0n ? "+" : "";
  return `${sign}${bps} bps`;
}

export function formatImpactPct(ratio: string): string {
  const trimmed = ratio.trim();
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  if (!/^\d+(\.\d+)?$/.test(unsigned)) return ratio;
  const [whole, frac = ""] = unsigned.split(".");
  if (whole === undefined) return ratio;
  const scaled = BigInt(whole) * 1_000_000n + BigInt((frac + "000000").slice(0, 6));
  const pct = scaled / 100n;
  const dollars = pct / 100n;
  const cents = (pct % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${dollars.toString()}.${cents}%`;
}

export function shortMint(mint: string): string {
  if (mint.length <= 10) return mint;
  return `${mint.slice(0, 4)}...${mint.slice(-4)}`;
}
