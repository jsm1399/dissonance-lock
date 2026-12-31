import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step, postsOf, type World } from "../src/lab/habitat.js";

test("a mind that sees matter move moves a post itself, and the deed is told apart from a stranger's", () => {
  const w: World = createWorld(1);
  const run = (s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };
  run(30);
  Object.assign(postsOf(w)[0]!, { x: postsOf(w)[0]!.x + 90 });
  run(120);
  const text = w.minds.flatMap((m) => m.log.map((l) => `${m.name}: ${l.text}`));
  const d = w.minds.map((m) => m.claims?.filter(Boolean).length ?? 0);
  console.log(JSON.stringify(text), d);
  assert.ok(d.filter((n) => n > 0).length >= 2);
  assert.ok(postsOf(w).every((p) => p.held === undefined));
  Object.assign(postsOf(w)[1]!, { y: postsOf(w)[1]!.y + 130 });
  run(6);
  assert.ok(w.minds.some((m) => m.blamed?.k === 1 && m.blamed.by < 0));
});
