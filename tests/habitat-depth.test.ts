import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, postsOf, reach, step, DEPTH } from "../src/lab/habitat.js";

test("a signal from a pushed post has farther to come", () => {
  assert.equal(reach({ x: 0, y: 0 }, 30, 40), 50);
  assert.equal(reach({ x: 0, y: 0, w: 120 }, 30, 40), 130);
});

test("in the dark, minds infer depth without giving up the law", () => {
  let found = 0, kept = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = createWorld(seed);
    w.curious = true;
    const run = (s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };
    run(60);
    w.dark = true;
    w.pulses = [];
    run(20);
    postsOf(w)[0]!.w = DEPTH;
    run(240);
    for (const m of w.minds) {
      const h = m.deep?.[0] ?? 0;
      if (h > 90) { found++; if (Math.abs(m.belief! - w.speed) / w.speed < 0.1) kept++; }
    }
  }
  console.log(`# depth inferred ${found}, law kept ${kept}`);
  assert.ok(found > 0 && kept > 0);
});
