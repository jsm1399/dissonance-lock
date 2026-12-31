import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step } from "../src/lab/habitat.js";
import { deed, gossip, notice, read, stalk } from "../src/lab/knower.js";

const A = { x: 200, y: 200 }, B = { x: 600, y: 400 };
const hush = (): void => {};

test("a mind reads a habit, waits there, is confirmed and then fooled", () => {
  const w = createWorld(), m = w.minds[0]!;
  [A, B, A, B].forEach((p, i) => notice(w, m, { t: (w.t = 20 * (i + 1)), ...p }, hush));
  assert.equal(m.know!.guess!.habit, "back");
  const far = Math.hypot(m.x - A.x, m.y - A.y);
  assert.ok(stalk(w, m, 1, hush) !== undefined && far > 0);
  notice(w, m, { t: (w.t = 100), ...A }, hush);
  assert.equal(m.know!.hit, 2);
  notice(w, m, { t: (w.t = 120), x: 800, y: 80 }, hush);
  assert.equal(m.know!.miss, 1);
});

test("no pattern, no guess", () => {
  assert.equal(read([{ t: 0, x: 60, y: 60 }, { t: 1, x: 800, y: 500 }, { t: 2, x: 100, y: 560 }, { t: 3, x: 820, y: 80 }]), null);
});

test("a deed arrives only when its light does, and minds tell each other", () => {
  const w = createWorld(), [a, b] = [w.minds[0]!, w.minds[1]!];
  deed(w, a.x + 200, a.y);
  step(w, 0.05);
  assert.equal(a.know, undefined);
  for (let i = 0; i < 400; i++) step(w, 0.05);
  assert.equal(a.know!.saw.length, 1);
  delete b.know;
  b.x = a.x + 20; b.y = a.y;
  gossip(w, () => true, hush);
  assert.equal(b.know!.saw.length, 1);
});
