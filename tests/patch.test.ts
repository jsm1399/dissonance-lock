import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step } from "../src/lab/habitat.js";
import { wake } from "../src/lab/caller.js";
import { drag, front, hold } from "../src/lab/patch.js";

test("a front crawls inside the patch and arrival agrees with it", () => {
  const w = createWorld(3);
  w.patch = { x: 200, y: 0, r: 50, t: 0, rays: [] };
  const p = { x: 0, y: 0, t0: 1 };
  assert.equal(drag(w, p, 400, 0), 100);
  assert.equal(front(w, p, 1, 0, 500), 400);
  assert.equal(drag(w, { ...p, t0: -1 }, 400, 0), 0);
});
test("nothing to steer before the law is known", () => {
  const w = createWorld(3);
  assert.match(hold(w), /Nothing to steer/);
  assert.equal(w.patch, undefined);
});
let right = 0, all = 0;
for (const seed of [1, 2, 5, 9, 14, 23]) for (const [x, y] of [[450, 320], [300, 250], [600, 400], [450, 90], [300, 100]]) test(`a mind that was not told: seed ${seed} at ${x},${y}`, () => {
  const w = createWorld(seed);
  w.caller = { ...wake(w), won: 0, over: 0 };
  w.you = { x: 2 * w.caller.cx - x!, y: 2 * w.caller.cy - y!, w: 0 }; // stand so the thing is where the patch is
  for (let i = 0; i < 1200; i++) step(w, 0.05);
  w.patch = { x: x!, y: y!, r: 100, t: w.t, rays: [] };
  for (let i = 0; i < 1800; i++) step(w, 0.05);
  const q = w.patch;
  console.log(seed, x, y, q.verdict, q.edge, q.rays.length);
  all++; if (q.ok) right++;
});
test("most edges come out right", () => { console.log("right", right, "of", all); assert.ok(right * 3 >= all * 2); });
