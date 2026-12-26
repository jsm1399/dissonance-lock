import { test } from "node:test";
import assert from "node:assert/strict";
import { BRIGHT, DATA, WOBBLE, fitStar, holds, judge, magnify, verdictText } from "../src/lab/realstar.js";

test("real star: readings are complete and in time order", () => {
  assert.equal(DATA.length, 148);
  assert.ok(DATA.every(([t, m], i) => m > 12 && m < 15 && (i === 0 || t > DATA[i - 1]![0])));
  assert.ok(BRIGHT.length > 30 && WOBBLE > 0.003 && WOBBLE < 0.008);
});
test("real star: our bending gives the textbook point-lens magnification", () => {
  for (const u of [0.01, 0.3, 1, 3]) assert.ok(Math.abs(magnify(u, 1, 1) - (u * u + 2) / (u * Math.sqrt(u * u + 4))) < 1e-6 * magnify(u, 1, 1));
  for (const n of [0, 1, 2, 3]) assert.ok(Math.abs(magnify(30, 1, n) - 1) < 0.05);
});
test("real star: our rules reproduce the observatory's published fit", () => {
  const f = fitStar(1, 1);
  assert.ok(Math.abs(f.tE - 8.8) < 0.2 && Math.abs(f.u0 - 0.065) < 0.004 && Math.abs(f.fs - 0.95) < 0.02);
  assert.ok(holds(f.miss));
});
test("real star: changed dimensions break even with their own numbers; changed strength does not", () => {
  for (const n of [0, 2, 3]) assert.ok(!holds(judge(1, n, true).miss));
  for (const k of [0.5, 2]) { assert.ok(!holds(judge(k, 1, false).miss)); assert.ok(holds(judge(k, 1, true).miss)); }
  assert.ok(!holds(judge(0, 1, true).miss));
  assert.match(verdictText(2, 1, true)[1], /cannot tell how strong/);
});
