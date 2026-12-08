import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  atomsForBudget,
  effectivePriceMicroUsd,
  MathInputError,
  parseUsdToMicro,
  savingsForAtoms,
  savingsMicroUsd,
  spreadBps,
} from "../lib/router/math.ts";

describe("router math", () => {
  it("parses usd into micro units", () => {
    assert.equal(parseUsdToMicro("1000"), 1_000_000_000n);
    assert.equal(parseUsdToMicro("1000.5"), 1_000_500_000n);
    assert.equal(parseUsdToMicro("0.000001"), 1n);
    assert.throws(() => parseUsdToMicro("0"), MathInputError);
    assert.throws(() => parseUsdToMicro("1.0000001"), MathInputError);
  });

  it("computes spread in basis points", () => {
    assert.equal(spreadBps(100_000_000n, 101_000_000n), 100n);
    assert.equal(spreadBps(133_550_000n, 133_550_000n), 0n);
    assert.throws(() => spreadBps(20n, 10n), MathInputError);
  });

  it("prices a fill and the savings versus the cheap leg", () => {
    const decimals = 8;
    const cheap = 100_000_000n;
    const other = 101_000_000n;
    const budget = 1_000_000_000n;
    const atoms = atomsForBudget(budget, decimals, other);
    assert.equal(atoms, 990_099_009n);
    const effective = effectivePriceMicroUsd(budget, atoms, decimals);
    assert.equal(effective, 101_000_000n);
    assert.equal(savingsMicroUsd(cheap, other, 1n), 1_000_000n);
    assert.equal(savingsForAtoms(cheap, other, atoms, decimals), 9_900_990n);
  });
});
