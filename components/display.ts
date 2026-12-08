/** Terminal display rounding. Quote math stays in lib/router. */

function absOf(value: bigint): { negative: boolean; abs: bigint } {
  return { negative: value < 0n, abs: value < 0n ? -value : value };
}

export function formatUsd2(micro: string): string {
  const { negative, abs } = absOf(BigInt(micro));
  const cents = (abs + 5_000n) / 10_000n;
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}$${whole.toString()}.${frac}`;
}

export function formatShareCount(atoms: string, decimals: number): string {
  const { negative, abs } = absOf(BigInt(atoms));
  const places = 4;
  const safe = Number.isInteger(decimals) && decimals > 0 ? decimals : 0;
  let rounded: bigint;
  if (safe <= places) {
    rounded = abs * 10n ** BigInt(places - safe);
  } else {
    const div = 10n ** BigInt(safe - places);
    rounded = (abs + div / 2n) / div;
  }
  const scale = 10_000n;
  const whole = rounded / scale;
  const frac = (rounded % scale).toString().padStart(places, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function formatShares4(atoms: string, decimals: number): string {
  return `${formatShareCount(atoms, decimals)} sh`;
}

export function microToUsd(micro: string): number | null {
  if (!/^\d+$/.test(micro)) return null;
  const value = BigInt(micro);
  if (value <= 0n) return null;
  const scale = 1_000_000n;
  return Number(value / scale) + Number(value % scale) / 1_000_000;
}

export function formatPlainUsd(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const cents = Math.round(value * 100);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100).toString()}.${(abs % 100).toString().padStart(2, "0")}`;
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const cents = Math.round(value * 100);
  const sign = cents > 0 ? "+" : cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${(abs / 100).toFixed(2)}%`;
}

export function formatUtcClock(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (part: number) => part.toString().padStart(2, "0");
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}
