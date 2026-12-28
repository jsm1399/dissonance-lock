import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, observe, step, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 60; i++) step(w, 1 / 60); };

test("a mind knows nothing until a signal reaches it", () => {
  const w = createWorld(7);
  step(w, 1 / 60);
  assert.ok(w.minds.every((m) => m.belief === null));
});

test("minds learn the speed, are surprised by a change, and revise", () => {
  for (const seed of [7, 99, 4321]) {
    const w = createWorld(seed);
    run(w, 40);
    for (const m of w.minds) assert.ok(Math.abs(m.belief! - 120) < 12, `${m.name} ${m.belief}`);
    w.speed = 180;
    const at = w.t;
    run(w, 45);
    for (const m of w.minds) {
      assert.ok(m.shock > at, `${m.name} not surprised`);
      assert.ok(Math.abs(m.belief! - 180) < 20, `${m.name} ${m.belief}`);
    }
  }
});

test("one odd observation is doubted, not believed", () => {
  const w = createWorld(3), m = w.minds[0]!;
  observe(w, m, 120);
  observe(w, m, 200);
  assert.equal(m.belief, 120);
  observe(w, m, 121);
  assert.ok(m.log.some((e) => e.text.includes("fluke")));
});
