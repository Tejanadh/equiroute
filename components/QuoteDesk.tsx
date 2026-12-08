"use client";

import { RouteTable } from "@/components/RouteTable";
import { isPublicQuote, type PublicQuote } from "@/lib/router/public";
import { useState } from "react";

type UniverseName = { symbol: string; name: string };

export function QuoteDesk({ universe }: { universe: UniverseName[] }) {
  const first = universe[0];
  const [symbol, setSymbol] = useState(first?.symbol ?? "");
  const [budgetUsd, setBudgetUsd] = useState("1000");
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const params = new URLSearchParams({ symbol, budgetUsd });
      const response = await fetch(`/api/quote?${params.toString()}`);
      const body: unknown = await response.json();
      if (!isPublicQuote(body)) {
        const message = typeof body === "object" && body !== null && "error" in body ? String(body.error) : "Quote failed.";
        setQuote(null);
        setError(message);
        return;
      }
      setQuote(body);
    } catch {
      setQuote(null);
      setError("Quote request failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <form className="desk" onSubmit={onSubmit}>
        <label>
          Underlying
          <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
            {universe.map((row) => (
              <option key={row.symbol} value={row.symbol}>{row.symbol} · {row.name}</option>
            ))}
          </select>
        </label>
        <label>
          USDC in
          <input value={budgetUsd} inputMode="decimal" onChange={(event) => setBudgetUsd(event.target.value)} />
        </label>
        <button type="submit" disabled={pending || symbol.length === 0}>{pending ? "Routing" : "Route"}</button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      {quote ? <RouteTable quote={quote} /> : <p className="note">No executable quote yet.</p>}
    </section>
  );
}
