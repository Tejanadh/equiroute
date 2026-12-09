"use client";

import { ConnectButton } from "@/components/ConnectButton";
import { ExecutionPanel } from "@/components/ExecutionPanel";
import { MarketStage } from "@/components/MarketStage";
import { ShareCard } from "@/components/ShareCard";
import { Watchlist } from "@/components/Watchlist";
import { formatUsd2 } from "@/components/display";
import { formatBps } from "@/lib/router/format";
import type { CatalogTicker, PublicQuote, ScanBody } from "@/lib/router/public";
import { useEffect, useMemo, useRef, useState } from "react";

function isScan(value: unknown): value is ScanBody {
  return typeof value === "object" && value !== null && "ok" in value && value.ok === true && "tickers" in value && "catalog" in value;
}

function isQuote(value: unknown): value is PublicQuote {
  return typeof value === "object" && value !== null && "ok" in value && value.ok === true && "legs" in value && "symbol" in value;
}

export function Terminal({ seed }: { seed: CatalogTicker[] }) {
  const [catalog, setCatalog] = useState(seed);
  const [ticker, setTicker] = useState("NVDA");
  const [amount, setAmount] = useState("1000");
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quotePending, setQuotePending] = useState(false);
  const [size, setSize] = useState("1000");
  const [scan, setScan] = useState<ScanBody | null>(null);
  const [scanPending, setScanPending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!/^\d+(\.\d{1,6})?$/.test(amount)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        setQuotePending(true);
        setQuoteError(null);
        try {
          const response = await fetch(`/api/route?ticker=${encodeURIComponent(ticker)}&amount=${encodeURIComponent(amount)}`, { signal: controller.signal });
          const body: unknown = await response.json();
          if (controller.signal.aborted) return;
          if (!isQuote(body)) {
            const message = typeof body === "object" && body !== null && "error" in body ? String(body.error) : "Quote failed.";
            setQuote(null);
            setQuoteError(message);
            return;
          }
          setQuote(body);
        } catch (error) {
          if (controller.signal.aborted) return;
          setQuote(null);
          setQuoteError(error instanceof Error ? error.message : "Quote failed.");
        } finally {
          if (!controller.signal.aborted) setQuotePending(false);
        }
      })();
    }, 350);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [ticker, amount]);

  useEffect(() => {
    const controller = new AbortController();
    let stop = false;
    void (async () => {
      setScanPending(true);
      try {
        let pending = true;
        let stale = false;
        for (let attempt = 0; attempt < 80 && !stop && (attempt === 0 || pending || stale); attempt += 1) {
          if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, pending ? 400 : 3000));
          if (stop) return;
          const refresh = refreshKey > 0 && attempt === 0 ? "&refresh=1" : "";
          const response = await fetch(`/api/scanner?sizeUsd=${size}${refresh}`, { signal: controller.signal });
          const body: unknown = await response.json();
          if (stop || !isScan(body)) return;
          setScan(body);
          if (body.catalog.length > 0) setCatalog(body.catalog);
          setScanPending(false);
          pending = body.pending === true;
          stale = body.stale === true;
          setRefreshing(pending || stale);
          if (!pending && !stale) break;
        }
      } catch {
        if (stop) return;
      } finally {
        if (!stop) {
          setScanPending(false);
          setRefreshing(false);
        }
      }
    })();
    return () => {
      stop = true;
      controller.abort();
    };
  }, [size, refreshKey]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      event.preventDefault();
      setSearchOpen(true);
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const matches = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return catalog.filter((row) => needle.length === 0 || row.symbol.toLowerCase().includes(needle) || row.name.toLowerCase().includes(needle)).slice(0, 8);
  }, [catalog, search]);
  const cardQuote = scan?.tickers.find((row) => row.symbol === ticker) ?? (quote?.symbol === ticker ? quote : null);
  const cardClip = scan?.tickers.some((row) => row.symbol === ticker) ? scan.sizeUsd : amount;
  const cardTime = cardQuote?.quotedAt ?? scan?.quotedAt ?? "";

  return (
    <div className="terminal">
      <header className="topbar">
        <div className="brand">
          <span className="word">equiroute</span>
          <span className="nav-link">Discover</span>
          <span className="sol"><span className={quotePending ? "dot wait" : "dot on"} />Solana</span>
        </div>
        <div className="search-wrap">
          <span className="search-icon" aria-hidden>⌕</span>
          <input
            ref={searchRef}
            className="search"
            value={search}
            placeholder="Search stocks"
            aria-label="Search stocks"
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearchOpen(false);
              if (event.key === "Enter" && matches[0]) {
                setTicker(matches[0].symbol);
                setSearchOpen(false);
              }
            }}
          />
          <kbd className="search-kbd">/</kbd>
          {searchOpen ? (
            <>
            <button type="button" className="search-back" aria-label="Close search" onClick={() => setSearchOpen(false)} />
            <ul className="search-pop">
              {matches.map((row) => (
                <li key={row.symbol}>
                  <button type="button" onClick={() => { setTicker(row.symbol); setSearch(""); setSearchOpen(false); }}>
                    <span>{row.symbol}</span>
                    <span>{row.legs.length} issuers</span>
                  </button>
                </li>
              ))}
            </ul>
            </>
          ) : null}
        </div>
        <div className="head-actions">
          <button type="button" className="ghost" disabled={!cardQuote} onClick={() => setShareOpen(true)}>Share Card</button>
          <ConnectButton />
        </div>
      </header>
      <main className="desk">
        <Watchlist catalog={catalog} scan={scan} ticker={ticker} size={size} onSize={setSize} onPick={setTicker} />
        <MarketStage
          catalog={catalog}
          ticker={ticker}
          quote={quote}
          amount={amount}
          scan={scan}
          pending={scanPending}
          refreshing={refreshing}
          onRefresh={() => setRefreshKey((value) => value + 1)}
          onPick={setTicker}
        />
        <ExecutionPanel catalog={catalog} ticker={ticker} amount={amount} quote={quote} error={quoteError} pending={quotePending} onAmount={setAmount} onShare={() => setShareOpen(true)} />
      </main>
      <footer className="tape" aria-label="Live scan prices">
        {(scan?.tickers.length ?? 0) === 0 ? <p className="tape-empty">{scanPending ? "Quoting issuers…" : "Live prices land with the scanner."}</p> : null}
        {(scan?.tickers ?? []).map((row) => (
          <button key={row.symbol} type="button" className={row.symbol === ticker ? "tape-item on" : "tape-item"} onClick={() => setTicker(row.symbol)}>
            <span>{row.symbol}</span>
            <span className="num">{row.bestLiquid ? formatUsd2(row.bestLiquid.effectivePriceMicroUsd) : "—"}</span>
            <span className={row.liquidSpreadBps == null ? "sub num" : "num up"}>{row.liquidSpreadBps == null ? "—" : formatBps(row.liquidSpreadBps)}</span>
          </button>
        ))}
      </footer>
      {shareOpen && cardQuote ? <ShareCard quote={cardQuote} clip={cardClip} quotedAt={cardTime} onClose={() => setShareOpen(false)} /> : null}
    </div>
  );
}
