import { test } from "node:test";
import assert from "node:assert/strict";
import { KAPPA, LENSES, ringFor, passes, decides } from "../src/lab/weigh.js";

const [white, kojima] = [LENSES[0]!, LENSES[1]!];
test("kappa is 8.144 mas per solar mass", () => assert.ok(Math.abs(KAPPA - 8.144) < 0.001));
test("the white dwarf accepts our gravity and rejects half, double and none", () => {
  assert.ok(Math.abs(ringFor(white, 1) - 31.6) < 0.1);
  assert.deepEqual([0, 0.5, 1, 2].map((k) => passes(white, k)), [false, false, true, false]);
  assert.ok(decides(white));
});
test("Kojima agrees with ours but cannot decide", () => {
  assert.ok(Math.abs(ringFor(kojima, 1) - 1.86) < 0.01);
  assert.deepEqual([0.5, 1, 2].map((k) => passes(kojima, k)), [true, true, true]);
  assert.ok(!decides(kojima) && !passes(kojima, 0));
});
