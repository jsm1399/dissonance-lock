import test from "node:test";
import assert from "node:assert/strict";
import { AWAY, createWorld, live, step } from "../src/lab/habitat.js";

test("a short absence is not reported and changes nothing", () => {
  const w = createWorld(3);
  assert.equal(live(w, 5), null);
  assert.equal(w.t, 0);
});

test("minds find a law changed just before you left", () => {
  const w = createWorld(3);
  w.curious = true;
  for (let i = 0; i < 600; i++) step(w, 0.05);
  w.speed = 80;
  const a = live(w, 300)!;
  assert.ok(Math.abs(w.t - 330) < 0.01);
  assert.ok(a.lines.some((l) => l.includes("gave up")));
  assert.ok(a.lines.some((l) => l.startsWith("Ivo holds") && l.includes("right")));
});

test("a long absence is lived only up to the cap", () => {
  const w = createWorld(4);
  w.curious = true;
  const a = live(w, 86400)!;
  assert.equal(a.lived, AWAY);
  assert.ok(Math.abs(w.t - AWAY) < 0.01);
});
