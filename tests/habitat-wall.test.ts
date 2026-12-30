import test from "node:test";
import assert from "node:assert/strict";
import { blocked, build, createWorld, energyOf, standing, step, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };

test("a wall costs energy, can be taken down, and cannot be built without energy", () => {
  const w = createWorld(3);
  build(w, 100, 100, 0);
  assert.equal(energyOf(w), 60);
  build(w, 155, 100, 0);
  assert.equal(standing(w).length, 0);
  assert.equal(energyOf(w), 80);
  w.energy = 10;
  build(w, 500, 500, 0);
  assert.equal(standing(w).length, 0);
});

test("a wall stops what arrives after it rose, not what had passed, nor the fourth direction", () => {
  const w = createWorld(3);
  w.walls = [{ x1: 100, y1: -100, x2: 100, y2: 100, up: 5 }];
  assert.equal(blocked(w, { x: 0, y: 0, t0: 10 }, 200, 0), true);
  assert.equal(blocked(w, { x: 0, y: 0, t0: 0 }, 200, 0), false);
  assert.equal(blocked(w, { x: 0, y: 0, t0: 10, w: 180 }, 200, 0), false);
});

test("a mind that loses one post looks into the silence", () => {
  let looked = 0, concluded = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = createWorld(seed);
    run(w, 30);
    const m = w.minds[0]!, x = 110 + (m.x - 110) * 0.6, y = 110 + (m.y - 110) * 0.6, a = Math.atan2(m.y - 110, m.x - 110);
    w.walls = [{ x1: x + Math.sin(a) * 45, y1: y - Math.cos(a) * 45, x2: x - Math.sin(a) * 45, y2: y + Math.cos(a) * 45, up: w.t }];
    let saw = false;
    for (let i = 0; i < 1200; i++) { step(w, 0.05); saw ||= !!m.hush; }
    if (saw) looked++;
    if (m.walled) concluded++;
  }
  console.log(`# looked ${looked} concluded ${concluded}`);
  assert.ok(looked > 6);
  assert.ok(concluded > 0);
});
