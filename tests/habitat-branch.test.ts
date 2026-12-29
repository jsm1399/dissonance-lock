import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, cross, keep, rewind, step, type World } from "../src/lab/habitat.js";

test("rewind leaves a second reality that runs under its own law and can be crossed into", () => {
  let w = createWorld(3);
  const past: World[] = [];
  for (let i = 0; i < 400; i++) { if (i === 300) w.speed = 180; step(w, 0.05); keep(past, w); }
  const left = w.t;
  w = rewind(w, past)!;
  assert.equal(w.speed, 120);
  assert.equal(w.other!.speed, 180);
  assert.equal(w.other!.t, left);
  step(w, 0.5);
  assert.equal(w.other!.t, left + 0.5);
  keep([], w);
  w = cross(w);
  assert.equal(w.speed, 180);
  assert.equal(w.side ?? 0, 0);
  assert.equal(w.other!.side, 1);
  assert.equal(w.other!.other, undefined);
});

test("a call to a post that was never raised here flies on without failing", () => {
  const w = createWorld(3);
  w.pulses.push({ x: 0, y: 0, t0: 0, r: 0, yours: false, heard: [0], call: 0, post: 9, ghost: true });
  assert.doesNotThrow(() => step(w, 1));
});
