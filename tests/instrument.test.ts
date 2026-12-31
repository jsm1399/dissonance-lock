import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, postsOf, send, step, type World } from "../src/lab/habitat.js";
import { solve, type Ping } from "../src/lab/instrument.js";

const ears = (at: [number, number][], x: number, y: number, deep: number, c = 120): Ping[] =>
  at.map(([ex, ey], by) => ({ id: 0, by, x: ex, y: ey, t: 5 + Math.hypot(x - ex, y - ey, deep) / c }));
const FOUR: [number, number][] = [[150, 150], [750, 160], [420, 520], [780, 540]];

test("four ears find place and depth from arrival times", () => {
  const f = solve(ears(FOUR, 450, 300, 180), 120);
  assert.ok(Math.hypot(f.x - 450, f.y - 300) <= 20 && Math.abs(f.deep - 180) <= 15);
  assert.equal(f.also, undefined);
});
test("three ears leave two places open", () => assert.ok(solve(ears(FOUR.slice(0, 3), 450, 300, 180), 120).also));
test("a false signal speed misplaces you", () => {
  const f = solve(ears(FOUR, 600, 420, 0), 200);
  assert.ok(Math.hypot(f.x - 600, f.y - 420, f.deep) > 60);
});

const run = (w: World, s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };
const call = (w: World, x: number, y: number, deep: number): void => { send(w, x, y, true); w.pulses[w.pulses.length - 1]!.w = deep; run(w, 20); };
test("in the world, three minds build a fourth ear and then place you", () => {
  let built = 0, close = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const w = createWorld(seed);
    run(w, 40);
    call(w, 450, 320, 180);
    run(w, 30);
    if (!postsOf(w).some((p) => p.ear && p.held === undefined)) continue;
    built++;
    call(w, 450, 320, 180);
    const f = w.mark!;
    console.log(seed, f.ears.length, f.x, f.y, f.deep, !!f.also, w.minds.map((m) => m.belief?.toFixed(0)).join());
    if (f.ears.length === 4 && Math.hypot(f.x - 450, f.y - 320, f.deep - 180) < 90) close++;
  }
  assert.ok(built >= 3 && close >= 2, `built ${built}, close ${close}`);
});
