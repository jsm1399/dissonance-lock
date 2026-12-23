import { test } from "node:test";
import assert from "node:assert/strict";
import { GAMMAS, JUDGES, allows, bending, warpVerdict } from "../src/lab/warp.js";
import { createSunBench, decodeSun } from "../src/lab/sun.js";

test("light grazing the Sun bends 1.75 arc seconds in our universe and not at all at γ = −1", () => {
  assert.ok(Math.abs(bending(1, 1) - 1.75) < 0.01);
  assert.equal(bending(1, -1), 0);
});

test("the measurements judge each universe", () => {
  assert.deepEqual(GAMMAS.map((g) => JUDGES.map((j) => allows(j, g))), [[false, false], [false, false], [true, true], [true, true], [true, false], [false, false]]);
  assert.match(warpVerdict(1.001), /Viking would have believed/);
});

test("the bend view is part of the link and draws with its controls", () => {
  const bench = createSunBench(), noop = (): void => undefined;
  const ctx = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k === "measureText" ? (s: string) => ({ width: s.length * 6 }) : k in t ? t[k] : noop), set(t, k: string, v) { t[k] = v; return true; } }) as unknown as CanvasRenderingContext2D;
  bench.act("sun:warp"); bench.act("sun:w:4");
  assert.equal(bench.code(), "23110w4");
  assert.equal(decodeSun("23110w6"), null);
  const ids = bench.draw(ctx, 0, 0, 712, 504, 1000).map((q) => q.id);
  assert.ok(["sun:w:0", "sun:wback", "sun:link"].every((i) => ids.includes(i)));
  bench.act("sun:wback");
  assert.equal(bench.code(), "23110");
});
