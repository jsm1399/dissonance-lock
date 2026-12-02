import test from "node:test";
import assert from "node:assert/strict";
import { cycleLaw, newLab } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, designOf } from "../src/lab/trials.js";
import { lawsOf, validate } from "../src/lab/world.js";

const base = { onChange() {}, onExit() {}, link: () => "x", copy: async () => true, cleared: () => [] as string[], onTrial() {}, trialLink: () => "x" };
const DI = TRIALS.findIndex((t) => t.id === "designer");
const HI = TRIALS.findIndex((t) => t.hidden !== undefined);
const world = (b: number | undefined, idx: number): string => {
  const o = createObservatory(b === undefined ? base : { ...base, seedBase: () => b });
  o.openTrial(idx);
  return JSON.stringify((o.lab() as Lab).spec);
};

test("session seed: no base keeps the fixed sequence; a base shifts it by exactly that much", () => {
  const t = TRIALS[DI];
  assert.equal(world(undefined, DI), JSON.stringify(t.world(1)));
  assert.equal(world(0, DI), JSON.stringify(t.world(1)));
  for (const b of [7, 1000, 424242]) assert.equal(world(b, DI), JSON.stringify(t.world(b + 1)));
  const h = TRIALS[HI];
  assert.equal(world(31337, HI), JSON.stringify(h.world(31338)));
});

test("session seed: different sessions meet different universes; RESET draws the next one from the base", () => {
  const seen = new Set<string>();
  for (const b of [0, 11, 222, 3333, 44444, 555555, 999999]) seen.add(world(b, DI));
  assert.ok(seen.size >= 6, `distinct universes across sessions: ${seen.size}`);
  const o = createObservatory({ ...base, seedBase: () => 5000 });
  o.openTrial(DI);
  const first = JSON.stringify((o.lab() as Lab).spec);
  o.pointerDown(-1, -1); // harmless miss
  o.openTrial(DI);
  const second = JSON.stringify((o.lab() as Lab).spec);
  assert.equal(first, JSON.stringify(TRIALS[DI].world(5001)));
  assert.equal(second, JSON.stringify(TRIALS[DI].world(5002)));
});

test("session seed: large seeds stay valid, always condemned at the start and solvable by the intended repair", () => {
  const t = TRIALS[DI];
  for (let i = 0; i < 60; i++) {
    const s = 1 + ((i * 16661 + 977) % 999999);
    const w = t.world(s);
    assert.deepEqual(validate(w), [], `seed ${s}`);
    const l = newLab(w); l.t = t.t;
    assert.equal(t.check(l, { guess: null, seed: s }).ok, false, `seed ${s} starts solved`);
    assert.equal(court(l).clean, false, `seed ${s}: court must condemn`);
    const d = designOf(s);
    assert.ok(d.n >= 1 && d.n <= 5 && d.goalDim === Math.floor(d.n) + 1);
    while (lawsOf(l.spec).dim !== d.goalDim) cycleLaw(l, "dim");
    assert.ok(lawsOf(l.spec).dim === d.goalDim);
  }
});

test("session seed: hidden-law universes at large seeds are valid laws", () => {
  const h = TRIALS[HI];
  for (const s of [1, 999999, 424243, 31338]) {
    const w = h.world(s);
    assert.deepEqual(validate(w), [], `seed ${s}`);
    assert.deepEqual(h.hidden?.(s), lawsOf(w));
  }
});
