import { test } from "node:test";
import assert from "node:assert/strict";
import { GAP, TRAVEL, SPEEDS, gapFor, lead, needed, passes, span, verdict } from "../src/lab/race.js";

test("the limits of Abbott et al. 2017 come back out", () => {
  assert.equal((GAP / TRAVEL).toExponential(0), "7e-16");
  assert.equal(((GAP - 10) / TRAVEL).toExponential(0), "-3e-15");
  assert.ok(passes((GAP - 0.01) / TRAVEL) && !passes(1e-15) && passes(-3e-15) && !passes(-4e-15));
});

test("gravity faster puts the ripple first, slower puts the flash first", () => {
  assert.equal(gapFor(0, GAP), GAP);
  assert.ok(lead(1e-6) > 0 && gapFor(-1e-6, 10) < 0);
  assert.ok(needed(1e-6) < 0 && /BEFORE/.test(verdict(1e-6)) && /wait/.test(verdict(-1e-6)));
});

test("ours passes and large changes fail", () => {
  assert.deepEqual(SPEEDS.filter(([, d]) => passes(d)).map(([, d]) => d), [-1e-15, 0, 5e-16]);
  assert.equal(span(lead(-0.5)), "85 million years");
});
