import { test } from "node:test";
import assert from "node:assert/strict";
import { forkEngine, turnEngine, total, TOTAL, type Rule } from "../src/lab/engine.js";

const late = (seed: number, rule: Rule): number => {
  const e = forkEngine(seed);
  for (let i = 0; i < 3000; i++) turnEngine(e, 0.1, rule);
  const before = e.done;
  for (let i = 0; i < 3000; i++) { turnEngine(e, 0.1, rule); assert.ok(Math.abs(total(e) - TOTAL) < 1e-6); assert.ok(Math.min(e.a, e.A, e.b, e.B, e.light) >= 0); }
  return e.done - before;
};

test("learned passage beats always open and random, energy conserved", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const l = late(seed, "learned"), a = late(seed, "always"), r = late(seed, "random");
    console.log(seed, l.toFixed(0), a.toFixed(0), r.toFixed(0));
    assert.ok(l > 2 * r && l > 2 * a);
  }
});
