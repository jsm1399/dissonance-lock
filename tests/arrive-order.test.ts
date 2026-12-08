import test from "node:test";
import assert from "node:assert/strict";
import { newLab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import type { WorldSpec } from "../src/lab/world.js";

const world = (arrive?: WorldSpec["arrive"]): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 25, echoSpeed: 6, rate: 1, shearMin: 0.05, changes: [] }],
  emitters: [
    { id: "S", domain: "root", pos: [10, 50], period: 4, phase: 0, hue: 10 },
    { id: "R", domain: "root", pos: [50, 10], period: 4, phase: 0, hue: 40, relay: { from: "S", delay: 0.3 } },
  ],
  ...(arrive ? { arrive } : {}),
});
const order = (w: WorldSpec, t: number) => { const l = newLab(w); l.t = t; return court(l).findings.find((f) => f.id === "order")!; };

test("ORDER judges the era before an ARRIVE change from any later scrub time", () => {
  const f = order(world({ t: 100, medium: "uniform" }), 200);
  assert.equal(f.verdict, "permits");
  assert.match(f.line, /pre-ARRIVE$/);
});

test("ORDER without ARRIVE keeps its wording", () => {
  const f = order(world(), 200);
  assert.equal(f.verdict, "permits");
  assert.doesNotMatch(f.line, /ARRIVE/);
});
