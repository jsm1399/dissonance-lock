import { test } from "node:test";
import assert from "node:assert/strict";
import { STONE, createWorld, mapOf, postsOf, step, stoneLeft, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 30; i++) step(w, 1 / 30); };
const settled = (): World => { const w = createWorld(7); w.curious = true; run(w, 30); return w; };

test("light brings news of a moved post", () => {
  const w = settled(); postsOf(w)[0]!.x += 150; run(w, 30);
  for (const m of w.minds) assert.equal(mapOf(m)[0]![0], 260);
});
test("minds spend stone on posts of their own", () => {
  const w = settled(); w.dark = true; run(w, 90);
  const raised = postsOf(w).filter((p) => p.by !== undefined);
  assert.ok(raised.length > 0);
  assert.equal(stoneLeft(w), STONE - raised.length);
});
test("posts moved in the dark mislead a mind about an unchanged law", () => {
  const w = settled(); w.dark = true; w.stone = 0;
  run(w, 15);
  for (const p of postsOf(w)) { p.x = 900 - p.x; p.y = 640 - p.y; }
  run(w, 240);
  assert.equal(w.speed, 120);
  assert.ok(w.minds.some((m) => Math.abs(m.belief! - 120) > 15), w.minds.map((m) => m.belief).join());
});
