export const PUBLIC_MAINNET_RPC = "https://api.mainnet-beta.solana.com";

/**
 * Methods the desk actually calls.
 * `sendTransaction` is how the wallet adapter broadcasts a signed swap.
 * Confirmation polls `getSignatureStatuses` and does not open a websocket.
 */
export const BROWSER_RPC_METHODS = [
  "getLatestBlockhash",
  "getSignatureStatuses",
  "getTransaction",
  "sendTransaction",
] as const;

export function rpcMethodAllowed(method: string): boolean {
  return (BROWSER_RPC_METHODS as readonly string[]).includes(method);
}

/** The public mainnet URL 403s when the browser sends Origin, so those desks use the same-origin proxy. */
export function browserUsesRpcProxy(configured: string | undefined): boolean {
  const value = configured?.trim() ?? "";
  return value.length === 0 || value === PUBLIC_MAINNET_RPC;
}
