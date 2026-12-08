import test from "node:test";
import assert from "node:assert/strict";
import { newLab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import type { WorldSpec } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";

const world = (T: number, from: "uniform" | "strata"): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 25, echoSpeed: 6, rate: 1, shearMin: 0.05, changes: [] }],
  emitters: [
    { id: "S", domain: "root", pos: [10, 50], period: 4, phase: 0, hue: 10 },
    { id: "R", domain: "root", pos: [50, 10], period: 4, phase: 0, hue: 40, relay: { from: "S", delay: 0.3 } },
  ],
  ...(from === "uniform" ? { laws: { ...LAWFUL, medium: "uniform" as const } } : {}),
  arrive: { t: T, medium: from === "uniform" ? "strata" : "uniform" },
});
const line = (T: number, from: "uniform" | "strata") => {
  const l = newLab(world(T, from)); l.t = 200;
  return court(l).findings.find((f) => f.id === "order")!.line;
};

test("ORDER tags a reversal born after the change as post-ARRIVE", () => {
  assert.match(line(60, "uniform"), /post-ARRIVE$/);
});
test("ORDER never calls a signal heard after an early change pre-ARRIVE", () => {
  assert.doesNotMatch(line(1, "uniform"), /pre-ARRIVE$/);
});
