import assert from "node:assert/strict";
import test from "node:test";
import { INTERACTIVE_RESERVE, minuteCap, startLimit } from "../lib/jupiter-budget.ts";

test("scan keeps four calls of the minute budget for the desk", () => {
  assert.equal(minuteCap(false), 20);
  assert.equal(minuteCap(true), 45);
  assert.equal(startLimit("scan", false), 20 - INTERACTIVE_RESERVE);
  assert.equal(startLimit("interactive", false), 20);
  assert.equal(startLimit("scan", true), 45 - INTERACTIVE_RESERVE);
  assert.equal(startLimit("interactive", true), 45);
});
