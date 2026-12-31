import { test } from "node:test";
import assert from "node:assert/strict";
import { DEPTH, createWorld, send, step } from "../src/lab/habitat.js";

test("a mind that sees you vanish accounts for your call from depth", () => {
  const w = createWorld(3);
  const m = w.minds[0]!;
  for (let i = 0; i < 400; i++) step(w, 0.1);
  w.you = { x: m.x + 100, y: m.y, w: 0 };
  step(w, 0.1);
  assert.ok(m.met);
  w.you.w = DEPTH;
  step(w, 0.1);
  assert.ok(m.vanished);
  m.belief = w.speed;
  const before = m.count;
  send(w, w.you.x, w.you.y, true);
  w.pulses[w.pulses.length - 1]!.w = DEPTH;
  w.dark = true;
  for (let i = 0; i < 60; i++) step(w, 0.1);
  assert.ok((m.vanished!.far ?? 0) > 120, String(m.vanished!.far));
  assert.ok(m.count >= before);
  delete m.trip; delete m.w; delete m.vanished!.checked; // still on the ground when you return
  w.you = { x: m.x + 50, y: m.y, w: 0 };
  step(w, 0.1);
  assert.equal(m.vanished, undefined);
});
