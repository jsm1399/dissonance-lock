import test from "node:test";
import assert from "node:assert/strict";
import { effectsOf } from "../src/lab/effects.js";
import { newLab } from "../src/lab/lab.js";
import type { WorldSpec } from "../src/lab/world.js";

const world = (r1: number, r2: number): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [[30, r1], [70, r2]].map(([x, rate], i) => ({ id: `d${i + 1}`, parent: "root", origin: [x, 50] as [number, number], scale: 1, extent: 10, echoSpeed: 6, rate, shearMin: null, changes: [] })),
  emitters: [{ id: "e1", domain: "root", pos: [10, 50], period: 4, phase: 0, hue: 10 }],
});
const row = (a: WorldSpec, b: WorldSpec) => {
  const A = newLab(a), B = newLab(b);
  B.probe = [90, 50];
  return effectsOf(A, B).rows[0];
};

test("two edits that offset each other are named", () => {
  const r = row(world(2, 1), world(1, 2));
  assert.equal(r.change, null);
  assert.ok(r.offset);
  assert.match(r.why, /^offset: /);
});

test("no edits, no reason", () => {
  const r = row(world(2, 1), world(2, 1));
  assert.equal(r.why, "");
  assert.equal(r.offset, false);
});
