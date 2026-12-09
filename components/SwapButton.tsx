"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useState } from "react";

export function SwapButton({ quoteResponse, legs }: { quoteResponse: Record<string, unknown>; legs?: unknown }) {
  const { publicKey, sendTransaction, connected } = useWallet();
  const { connection } = useConnection();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  async function onSwap() {
    if (!publicKey) return;
    setPending(true);
    setError(null);
    setSignature(null);
    try {
      const response = await fetch("/api/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quoteResponse, userPublicKey: publicKey.toBase58(), legs }),
      });
      const body = await response.json() as { swapTransaction?: string; error?: string };
      if (!response.ok || typeof body.swapTransaction !== "string") {
        setError(body.error ?? "Swap build failed.");
        return;
      }
      const raw = Uint8Array.from(atob(body.swapTransaction), (char) => char.charCodeAt(0));
      const transaction = VersionedTransaction.deserialize(raw);
      const sig = await sendTransaction(transaction, connection);
      const latest = await connection.getLatestBlockhash("confirmed");
      await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
      setSignature(sig);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Swap failed.");
    } finally {
      setPending(false);
    }
  }

  if (signature) {
    return <a href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">Solscan</a>;
  }
  return (
    <span className="swap">
      <button type="button" disabled={!connected || pending} onClick={onSwap}>
        {pending ? "Signing" : "Swap"}
      </button>
      {error ? <span className="miss">{error}</span> : null}
    </span>
  );
}
