"use client";

import { WalletNotReadyError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { useEffect, useMemo, useState } from "react";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./wallet.css";
import { browserUsesRpcProxy } from "@/lib/browser-rpc";

function initialEndpoint(): string {
  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL;
  if (!browserUsesRpcProxy(configured)) return configured?.trim() ?? "";
  return "http://127.0.0.1/api/rpc";
}

export function WalletProviders({ children }: { children: React.ReactNode }) {
  const wallets = useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], []);
  const [mounted, setMounted] = useState(false);
  const [endpoint, setEndpoint] = useState(initialEndpoint);
  useEffect(() => {
    setMounted(true);
    if (!browserUsesRpcProxy(process.env.NEXT_PUBLIC_SOLANA_RPC_URL)) return;
    setEndpoint(`${window.location.origin}/api/rpc`);
  }, []);
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider
          wallets={wallets}
          autoConnect={mounted}
          onError={(error) => {
            if (error instanceof WalletNotReadyError) return;
            console.error(error);
          }}
        >
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
