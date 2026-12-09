export const INTERACTIVE_RESERVE = 4;
export const INTERACTIVE_MAX_WAIT_MS = 3_000;

export function minuteCap(keyed: boolean): number {
  return keyed ? 45 : 20;
}

/** Scan stops once only the interactive reserve is left. The desk may use that reserve. */
export function startLimit(lane: "interactive" | "scan", keyed: boolean): number {
  const cap = minuteCap(keyed);
  return lane === "scan" ? Math.max(0, cap - INTERACTIVE_RESERVE) : cap;
}
