import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, expected, observe, step, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 60; i++) step(w, 1 / 60); };

test("surprise is the mismatch between predicted and felt arrival", () => {
  const w = createWorld(3), m = w.minds[0]!;
  observe(w, m, 120, 240);
  observe(w, m, 160, 240);
  assert.ok(Math.abs(m.miss! - (-0.5)) < 1e-9);
  assert.ok(m.surprise! > 3.5);
});

test("every one of several law changes breaks the belief and it is rebuilt", () => {
  for (const seed of [7, 99, 4321]) {
    const w = createWorld(seed);
    run(w, 40);
    for (const speed of [180, 80, 270, 53, 120]) {
      w.speed = speed;
      const at = w.t;
      run(w, 90);
      for (const m of w.minds) {
        assert.ok(m.shock > at, `${seed} ${m.name} not surprised at ${speed}`);
        assert.ok(Math.abs(m.belief! - speed) < speed * 0.12, `${seed} ${m.name} ${m.belief} at ${speed}`);
      }
    }
  }
});

test("a mind predicts a beacon signal before it arrives", () => {
  const w = createWorld(7);
  run(w, 40);
  w.pulses = [{ x: 0, y: 0, t0: w.t, r: 0, yours: false, heard: [] }];
  const m = w.minds[0]!;
  assert.ok(Math.abs(expected(w, m)! - (w.t + Math.hypot(m.x, m.y) / m.belief!)) < 1e-9);
});
