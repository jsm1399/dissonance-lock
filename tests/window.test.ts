import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, keep, pane, rewind, step, type World } from "../src/lab/habitat.js";

function two(): World {
  const past: World[] = [];
  const w = createWorld(7);
  assert.equal(pane(w, 450, 320), "alone");
  for (let i = 0; i < 600; i++) { step(w, 0.05); keep(past, w); }
  return rewind(w, past)!;
}
const open = (w: World): string => pane(w, w.minds[0]!.x, w.minds[0]!.y);
const run = (w: World, s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };

test("a window needs energy, and O again closes both sides", () => {
  const w = two();
  w.energy = 1; assert.equal(open(w), "spent");
  w.energy = 100; assert.equal(open(w), "open");
  assert.ok(w.pane && w.other!.pane);
  assert.equal(open(w), "shut");
  assert.ok(!w.pane && !w.other!.pane);
});

test("a mind that looks through meets its other self", () => {
  const w = two();
  open(w); run(w, 25);
  assert.equal(w.minds[0]!.twin?.met, true);
  assert.equal(w.other!.minds[0]!.twin?.met, true);
  assert.ok(w.minds[0]!.log.some((e) => e.text === "through the window: myself"));
});

test("selves from worlds with different laws find they differ", () => {
  const w = two();
  w.minds[0]!.belief = 120; w.other!.minds[0]!.belief = 60;
  w.minds[0]!.x = w.other!.minds[0]!.x; w.minds[0]!.y = w.other!.minds[0]!.y;
  open(w); step(w, 0.05);
  assert.equal(w.minds[0]!.twin?.differs, true);
  assert.equal(w.other!.minds[0]!.twin?.differs, true);
});

test("with no other self there, it says so", () => {
  const w = two();
  for (const m of w.other!.minds) { m.x = 80; m.y = 80; }
  w.minds[0]!.x = 700; w.minds[0]!.y = 500;
  w.other!.minds[0]!.trip = { until: 1e9, you: false, post: false };
  open(w); run(w, 33);
  assert.ok(w.minds[0]!.twin?.done !== undefined);
  assert.ok(!w.minds[0]!.twin?.met);
});
