import test from "node:test";
import assert from "node:assert/strict";
import { newLab, rebuild, moveSel } from "../src/lab/lab.js";
import { forkLab } from "../src/lab/fork.js";
import { effectsOf, orderLines, overtakes } from "../src/lab/effects.js";
import type { Beat } from "../src/lab/effects.js";
import type { WorldSpec } from "../src/lab/world.js";

/** open plane, speed 6, probe at (50,50): e1 and e2 are both 30 units off, so each pulse is heard 5 s after it leaves */
const world = (): WorldSpec => ({
  v: 1, rootSpeed: 6, domains: [],
  emitters: [
    { id: "e1", domain: "root", pos: [20, 50], period: 10, phase: 0, hue: 10 },
    { id: "e2", domain: "root", pos: [80, 50], period: 10, phase: 1, hue: 200 },
  ],
});
const pair = () => { const b = newLab(world()), a = forkLab(b); return [a, b] as const; };

test("overtakes: counts only pairs left in one order and heard in the other, beyond the margin", () => {
  const beat = (source: string, k: number, launch: number, t: number): Beat => ({ source, k, launch, t });
  const list = [beat("x", 1, 0, 10), beat("y", 1, 2, 5), beat("z", 1, 4, 4.2), beat("w", 1, 4.1, 14)];
  const o = overtakes(list.sort((p, q) => p.launch - q.launch));
  // x left first and is heard after y and z; y is heard after z by only 0.8 (> margin) so that pair counts too
  assert.deepEqual([...o.keys()].sort(), ["x|1~y|1", "x|1~z|1", "y|1~z|1"]);
  assert.equal(overtakes([beat("p", 1, 0, 5), beat("q", 1, 0.1, 4.9)]).size, 0, "inside the margin nothing is out of order");
});

test("order: a world heard in order against one that is not: counts, first pair and the tested cause", () => {
  const [a, b] = pair();
  moveSel(b, { kind: "emitter", id: "e2" }, [48, 50]);
  rebuild(b);
  const v = effectsOf(a, b);
  assert.equal(v.order.a.pairs, 0);
  assert.ok(v.order.b.pairs >= 20, `B pairs ${v.order.b.pairs}`);
  assert.equal(v.order.b.fresh, v.order.b.pairs);
  const f = v.order.b.first!;
  assert.equal(f.early.source, "e1");
  assert.equal(f.late.source, "e2");
  assert.ok(f.early.launch < f.late.launch && f.early.t > f.late.t);
  assert.equal(v.order.cause?.world, "B");
  assert.equal(v.order.cause?.fixes.length, 1);
  assert.match(v.order.cause!.fixes[0].label, /e2 moved/);
  const text = orderLines(v.order).map((l) => l.text).join("\n");
  assert.match(text, /A 0 · B \d+/);
  assert.match(text, /\d+ pairs go out of order in B, 0 pairs in A/);
  assert.match(text, /tested: undo "e2 moved" and that pair is heard in order again/);
});

test("order: the same world on both sides says so, and an ordered world says that", () => {
  const [a, b] = pair();
  assert.match(orderLines(effectsOf(a, b).order)[0].text, /hears every pulse in the order it left/);
  const [c, d] = pair();
  moveSel(c, { kind: "emitter", id: "e2" }, [48, 50]); rebuild(c);
  moveSel(d, { kind: "emitter", id: "e2" }, [48, 50]); rebuild(d);
  const same = effectsOf(c, d).order;
  assert.equal(same.a.fresh + same.b.fresh, 0);
  assert.match(orderLines(same)[0].text, /ORDER: no pair changes order between A and B \(heard out of order: A \d+ · B \d+\)/);
});

test("order: a scrambled A is read the other way round (pairs only A has)", () => {
  const [a, b] = pair();
  moveSel(a, { kind: "emitter", id: "e2" }, [48, 50]); rebuild(a);
  const v = effectsOf(a, b);
  assert.equal(v.order.b.pairs, 0);
  assert.equal(v.order.cause?.world, "A");
  assert.match(orderLines(v.order).map((l) => l.text).join("\n"), /0 pairs go out of order in B, \d+ pairs in A/);
});
