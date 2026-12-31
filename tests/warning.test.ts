import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step, keep, rewind, postsOf, type World } from "../src/lab/habitat.js";

for (const again of [true, false]) test(`a warning crosses a rewind and ${again ? "comes true" : "fails"}`, () => {
  let w = createWorld(1);
  const past: World[] = [];
  const run = (s: number): void => { for (let i = 0; i < s * 20; i++) { step(w, 0.05); keep(past, w); } };
  for (const m of w.minds) m.turns = true;
  run(20);
  const move = (): void => { const p = postsOf(w)[0]!; p.x += 90; p.y += 40; };
  move(); run(6);
  assert.ok(w.minds.some((m) => m.cry), "someone called back");
  w = rewind(w, past)!;
  run(2);
  const i = w.minds.findIndex((m) => m.warned);
  assert.ok(i >= 0, "the earlier self heard it");
  if (again) move();
  run(30);
  const m = w.minds[i]!;
  assert.ok(m.log.some((l) => (again ? /as I warned/ : /not mine/).test(l.text)));
});
