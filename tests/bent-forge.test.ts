import test from "node:test";
import assert from "node:assert/strict";
import { TRIALS } from "../src/lab/trials.js";
import { checkGoal, goalProblems, judge, keepOf } from "../src/lab/forge.js";
import type { Goal } from "../src/lab/forge.js";
import type { ProbePos } from "../src/lab/forge.js";
import { bentSettled, causalOrder, moveSel, newLab, pumpFields, settleBent } from "../src/lab/lab.js";
import type { WorldSpec } from "../src/lab/world.js";

const shadow = TRIALS.find((t) => t.id === "shadow")!;
const CAUSAL: Goal = { kind: "causal" };
const world = (path: "straight" | "bent"): WorldSpec => {
  const w = JSON.parse(JSON.stringify(shadow.world())) as WorldSpec;
  w.laws = { time: "local", medium: "strata", dim: 2, loss: 0, noise: 0, gauss: "holds", path };
  return w;
};
/** a probe position where, on chords, a relayed effect is heard before its cause */
const reversedOnChords = (): ProbePos => {
  const l = newLab(world("straight")); l.t = shadow.t;
  for (let x = 5; x <= 95; x += 10) for (let y = 5; y <= 95; y += 10) {
    moveSel(l, { kind: "probe", id: "probe" }, [x, y]);
    if (causalOrder(l).reversed > 0) return { x, y };
  }
  throw new Error("no reversal found");
};

test("forge: ORDERED and CAUSAL are now judged under PATH·BENT (no refusal)", () => {
  assert.deepEqual(goalProblems(world("bent"), CAUSAL), []);
  const three = world("bent");
  three.emitters.push({ id: "T", domain: "root", pos: [85, 85], period: 5, phase: 0, hue: 130 });
  assert.deepEqual(goalProblems(three, { kind: "ordered" }), []);
});

test("forge causal: the same probe fails on chords and passes on bent paths (the slow well is bypassed)", () => {
  const p = reversedOnChords();
  const st = judge(world("straight"), CAUSAL, keepOf(world("straight"), CAUSAL), shadow.t, p);
  const bt = judge(world("bent"), CAUSAL, keepOf(world("bent"), CAUSAL), shadow.t, p);
  assert.equal(st.ok, false, st.status);
  assert.match(st.status, /heard before their cause/);
  assert.equal(bt.ok, true, bt.status);
});

test("forge causal: a live bent lab says it is still solving, then judges on solved paths", () => {
  const spec = world("bent");
  const l = newLab(spec); l.t = shadow.t;
  assert.equal(bentSettled(l), false);
  const early = checkGoal(l, CAUSAL, keepOf(spec, CAUSAL));
  assert.equal(early.ok, false);
  assert.match(early.status, /solving bent paths/);
  let g = 0;
  while (pumpFields(l, 5) > 0 && g++ < 200) { /* the Observatory pumps a few ms per frame */ }
  assert.equal(bentSettled(l), true);
  const done = checkGoal(l, CAUSAL, keepOf(spec, CAUSAL));
  assert.doesNotMatch(done.status, /solving/);
  settleBent(l); // idempotent once settled
  assert.equal(bentSettled(l), true);
});

test("bentSettled is trivially true off PATH·BENT and in worlds with no domains", () => {
  const a = newLab(world("straight")); a.t = shadow.t;
  assert.equal(bentSettled(a), true);
});
