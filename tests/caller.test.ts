import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step, shout } from "../src/lab/habitat.js";
import { wake } from "../src/lab/caller.js";

const run = (seed: number) => {
  const w = createWorld(seed);
  w.caller = wake(w);
  let x = 300, y = 500;
  const go = (s: number) => { for (let i = 0; i < s * 20; i++) { w.you = { x, y, w: 0 }; step(w, 0.05); } };
  go(17); shout(w, x, y); go(10);
  assert.ok(w.caller.pivot, "pivot staked");
  x = 620; y = 200; go(1); shout(w, x, y); go(10);
  return w.caller;
};
for (const [seed, late] of [[1, false], [7, true]] as const) test(`law ${late ? "then" : "now"} is found`, () => {
  const c = run(seed);
  assert.equal(c.late, late);
  assert.equal(c.won, late ? 1 : 0);
});
