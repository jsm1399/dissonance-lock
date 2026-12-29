import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, keep, rewind, step, type World } from "../src/lab/habitat.js";

test("after a rewind the minds catch broken cause and effect, and the law survives it", () => {
  for (const seed of [7, 99, 4321]) {
    let w = createWorld(seed);
    const past: World[] = [];
    const run = (s: number): void => { for (let i = 0; i < s * 60; i++) { step(w, 1 / 60); keep(past, w); } };
    run(40);
    assert.ok(w.minds.every((m) => m.torn === undefined));
    const now = w.t;
    w = rewind(w, past)!;
    assert.ok(now - w.t >= 12 && now - w.t < 14);
    run(20);
    for (const m of w.minds) {
      assert.ok(m.log.some((e) => /before it was sent|second time|from now/.test(e.text)), m.name);
      assert.ok(Math.abs(m.belief! - 120) < 12, `${m.name} ${m.belief}`);
    }
  }
});
test("there is nothing to rewind in a new world", () => {
  assert.equal(rewind(createWorld(1), []), null);
});
