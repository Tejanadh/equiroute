import { parseUsdToMicro } from "./math.ts";

/** True when the typed USD box is the same micro-USD clip this quote spent. */
export function amountMatchesSpent(amount: string, spentMicroUsd: string): boolean {
  try {
    return parseUsdToMicro(amount) === BigInt(spentMicroUsd);
  } catch {
    return false;
  }
}

/** Null when the signature landed. A set `err` means the swap failed on chain. */
export function confirmationFailure(value: { err: unknown } | null | undefined): string | null {
  if (!value || value.err != null) return "Transaction failed on chain.";
  return null;
}
