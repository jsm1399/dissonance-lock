import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, keep, rewind, shout, step, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number, past?: World[]): void => { for (let i = 0; i < s * 20; i++) { step(w, 0.05); if (past) keep(past, w); } };
/** call, undo it at once, and let the minds hear it from ahead */
function ahead(seed: number): World {
  const w = createWorld(seed), past: World[] = [];
  run(w, 40, past);
  shout(w, 450, 320);
  run(w, 0.3, past);
  const due = w.called!.t0;
  const back = rewind(w, past)!;
  assert.ok(!back.pulses.some((p) => p.ping && p.ghost), "no reports from the undone future");
  run(back, 7);
  assert.equal(back.meet?.due, due, `seed ${seed}: the stamp gives the time`);
  return back;
}
test("minds place a call not yet made, and someone goes", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const w = ahead(seed), a = w.meet!;
    const spots = [a, ...(a.also ? [a.also] : [])];
    const off = Math.min(...spots.map((s) => Math.hypot(s.x - 450, s.y - 320, s.deep)));
    const g = w.minds[a.goers[0]!]!, was = Math.hypot(g.x - a.x, g.y - a.y);
    run(w, Math.max(0, a.due - w.t));
    const now = Math.hypot(g.x - a.x, g.y - a.y);
    console.log(seed, "ears", a.ears, "off", off.toFixed(0), "walk", was.toFixed(0), "->", now.toFixed(0));
    assert.ok(off <= 90);
    assert.ok(now <= Math.max(20, was - 100));
  }
});
test("keeping it and breaking it are remembered", () => {
  const w = ahead(1), a = w.meet!;
  run(w, a.due - w.t);
  shout(w, a.x, a.y, a.deep);
  assert.equal(w.meet!.end, "kept");
  assert.ok(!w.minds.some((m) => m.stood));
  const v = ahead(1);
  run(v, v.meet!.due - v.t + 4);
  assert.equal(v.meet!.end, "broken");
  assert.ok(v.meet!.goers.every((i) => v.minds[i]!.stood));
});
test("a call after a rewind is still timed by the instrument", () => {
  const w = ahead(2);
  run(w, 14);
  shout(w, 300, 300);
  const id = w.t;
  run(w, 8);
  assert.ok(w.minds.some((m) => m.pings?.[0]?.id === id));
});
