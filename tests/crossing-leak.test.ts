import test from "node:test";
import assert from "node:assert/strict";
import { DEPTH, createWorld, keep, postsOf, rewind, step, type World } from "../src/lab/habitat.js";

function split(seed: number, deep: number): World {
  let w = createWorld(seed);
  const past: World[] = [];
  for (let i = 0; i < 600; i++) { if (i % 20 === 0) keep(past, w); step(w, 0.05); }
  w = rewind(w, past)!;
  Object.assign(postsOf(w.other!)[0]!, { x: 450, y: 300, w: deep });
  return w;
}
const run = (w: World): void => { for (let i = 0; i < 4000; i++) step(w, 0.05); };

test("a deep post in the other reality lets some mind infer another world", () => {
  let found = 0;
  for (const seed of [1, 2, 3, 4]) {
    const w = split(seed, DEPTH);
    run(w);
    for (const m of w.minds) for (const [x, y] of m.beyond ?? []) { found++; assert.ok(Math.hypot(x - 450, y - 300) < 40, "the empty place is the leaked one"); }
  }
  assert.ok(found > 0);
});

test("with nothing pushed deep, nothing crosses and no mind infers a second world", () => {
  const w = split(1, 0);
  run(w);
  assert.ok(!w.pulses.some((p) => p.leak));
  assert.ok(w.minds.every((m) => !m.beyond));
});
