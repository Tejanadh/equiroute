import { Terminal } from "@/components/Terminal";
import { ISSUER_LABEL, UNIVERSE } from "@/lib/router/universe";
import type { CatalogTicker } from "@/lib/router/public";

export default function HomePage() {
  const seed: CatalogTicker[] = UNIVERSE.map((row) => ({
    symbol: row.symbol,
    name: row.name,
    legs: row.legs.map((leg) => ({
      issuer: leg.issuer,
      issuerLabel: ISSUER_LABEL[leg.issuer],
      coinId: leg.coinId,
      mint: "",
      decimals: null,
      tokenSymbol: row.symbol,
      referenceMicroUsd: null,
    })),
  }));
  return <Terminal seed={seed} />;
}
