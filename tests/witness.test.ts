import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, keep, rewind, shout, step, type World } from "../src/lab/habitat.js";
import { shelter } from "../src/lab/witness.js";
import { deed } from "../src/lab/knower.js";

const say = (w: World) => (m: World["minds"][number], s: string): void => { m.log.push({ t: w.t, text: s }); };

/** live a while beside Ivo, shelter it, call, let the ring pass, rewind */
function setup(seed: number, sheltered = true) {
  let w = createWorld(seed);
  const past: World[] = [];
  const you = { x: 0, y: 0, w: 0 };
  const run = (s: number): void => { for (let i = 0; i < s * 20; i++) { w.you = { ...you }; step(w, 0.05); keep(past, w); } };
  you.x = 450; you.y = 500;
  run(14);
  const m = w.minds[0]!;
  you.x = m.x; you.y = Math.min(630, m.y + 100);
  if (sheltered) assert.match(shelter(w, you.x, you.y, -Math.PI / 2, say(w)), /Ivo is sheltered/);
  run(1);
  const at = w.t, spot = { x: you.x, y: you.y };
  shout(w, you.x, you.y);
  run(3);
  const now = w.t, energy = w.energy!;
  w = rewind(w, past)!;
  assert.ok(now - w.t >= 12);
  past.length = Math.min(past.length, 1);
  return { get w() { return w; }, past, you, run, at, spot, energy };
}
const claim = (w: World) => w.witness!.claims.find((c) => c.k === "call")!;

test("the sheltered mind keeps what it lived; the others lose it", () => {
  const s = setup(3), w = s.w;
  assert.equal(w.witness!.who, 0);
  assert.equal(w.haven, undefined);
  assert.ok(Math.abs(claim(w).t - s.at) < 0.01 && claim(w).t > w.t);
  assert.ok(w.minds[0]!.log.some((e) => e.t > w.t), "a memory from ahead");
  assert.ok(w.minds.slice(1).every((m) => m.log.every((e) => e.t <= w.t + 1e-9)));
  assert.ok(w.pulses.every((p) => !p.ghost && !p.ahead), "nothing else flies back");
  assert.ok(Math.abs(w.energy! - s.energy) < 1e-9, "energy spent stays spent");
});
test("without a shelter nothing is remembered", () => {
  const s = setup(3, false);
  assert.equal(s.w.witness, undefined);
});
for (const seed of [1, 3, 7, 11]) test(`do it again and it comes true, seed ${seed}`, () => {
  const s = setup(seed), c = claim(s.w);
  s.you.x = s.spot.x; s.you.y = s.spot.y;
  s.run(c.t - s.w.t);
  const m = s.w.minds[0]!;
  assert.ok(Math.hypot(m.x - c.x, m.y - c.y) < 130, "it went there unasked");
  shout(s.w, s.you.x, s.you.y);
  s.run(8);
  const v = claim(s.w);
  assert.equal(v.judged[0], true);
  assert.ok(s.w.witness!.heard.length > 0);
  for (const j of s.w.witness!.heard) assert.notEqual(v.judged[j], false);
  assert.ok(s.w.witness!.heard.some((j) => v.judged[j] === true && s.w.minds[j]!.trust![0]! > 0.5));
});
for (const seed of [1, 3, 7, 11]) test(`do otherwise and it learns it remembers one world, seed ${seed}`, () => {
  const s = setup(seed);
  s.run(22);
  const c = claim(s.w);
  assert.equal(c.ok, false);
  assert.ok(s.w.minds[0]!.once);
  assert.ok(s.w.minds[0]!.log.some((e) => /only one world/.test(e.text)));
});
test("a shelter drains until it gives out", () => {
  const w = createWorld(2);
  const m = w.minds[0]!;
  shelter(w, m.x, m.y + 60, -Math.PI / 2, say(w));
  for (let i = 0; i < 1000; i++) step(w, 0.05);
  assert.equal(w.haven, undefined);
  assert.ok(m.log.some((e) => /gave out/.test(e.text)));
});
test("a rewind with a changed law in place keeps both sound", () => {
  let w = createWorld(5);
  const past: World[] = [];
  const run = (s: number): void => { for (let i = 0; i < s * 20; i++) { w.you = { x: 450, y: 500, w: 0 }; step(w, 0.05); keep(past, w); } };
  run(20);
  w.patch = { x: 450, y: 300, r: 100, t: w.t, rays: [] };
  run(30);
  w = rewind(w, past)!;
  run(60);
  assert.ok(w.patch, "the patch was already there");
  assert.ok(w.minds.every((m) => Number.isFinite(m.x) && Number.isFinite(m.y)));
});
test("a deed of yours is remembered too, and comes true if repeated", () => {
  let w = createWorld(3);
  const past: World[] = [];
  const you = { x: 450, y: 500, w: 0 };
  const run = (s: number): void => { for (let i = 0; i < s * 20; i++) { w.you = { ...you }; step(w, 0.05); keep(past, w); } };
  run(14);
  const m = w.minds[0]!;
  shelter(w, m.x, m.y + 100, -Math.PI / 2, say(w));
  run(1);
  deed(w, you.x, you.y);
  run(3);
  w = rewind(w, past)!;
  const c = w.witness!.claims.find((q) => q.k === "deed")!;
  assert.ok(c);
  run(c.t - w.t);
  deed(w, you.x, you.y);
  run(8);
  assert.equal(w.witness!.claims.find((q) => q.k === "deed")!.judged[0], true);
});
