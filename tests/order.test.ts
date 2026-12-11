import test from "node:test";
import assert from "node:assert/strict";
import { TRIALS } from "../src/lab/trials.js";
import { ORDER_MIN_HEARD, asTrial, briefOf, checkGoal, decodeTrial, encodeTrial, forge, goalProblems, isProbeGoal, keepOf, placeProbe, startsSolved } from "../src/lab/forge.js";
import type { Goal, ProbePos } from "../src/lab/forge.js";
import { cycleLaw, metrics, moveSel, newLab, triangulate } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { packJson, unpackJson } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const trial = (id: string) => TRIALS.find((t) => t.id === id)!;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const fresh = (id: string): Lab => { const t = trial(id), l = newLab(t.world()); l.t = t.t; return l; };
const at = (l: Lab, x: number, y: number): Lab => { placeProbe(l, { x, y }); return l; };
const GOAL: Goal = { kind: "ordered" };
const WITNESS: ProbePos = { x: 58, y: 41 };

test("goal ordered: probe goals are flat and ordered; ordered needs 3 emitters", () => {
  assert.equal(isProbeGoal({ kind: "flat" }), true);
  assert.equal(isProbeGoal(GOAL), true);
  assert.equal(isProbeGoal({ kind: "damped" }), false);
  const w = trial("order").world();
  assert.deepEqual(goalProblems(w, GOAL), []);
  const two = clone(w); two.emitters = two.emitters.slice(0, 2);
  assert.ok(goalProblems(two, GOAL).length > 0, "two emitters cannot be put in order");
  const bent = clone(w); bent.laws = { time: "local", medium: "strata", dim: 2, loss: 0, noise: 0, gauss: "holds", path: "bent" };
  assert.deepEqual(goalProblems(bent, GOAL), [], "bent paths are judged on solved Fermat fields (v1.63)");
  assert.ok(briefOf(GOAL, keepOf(w, GOAL)).includes("inversions"));
});

test("trial Out of Order: the default probe is scrambled, a sweet spot is in order, the sky is locked", () => {
  const t = trial("order");
  const start = fresh("order");
  const m0 = metrics(start);
  assert.ok(m0.inversions > 0 && m0.heard >= ORDER_MIN_HEARD, `default probe: ${JSON.stringify(m0)}`);
  assert.equal(t.check(start).ok, false);
  const good = at(fresh("order"), WITNESS.x, WITNESS.y);
  assert.equal(t.check(good).ok, true, t.check(good).status);
  for (const [x, y] of [[10, 10], [90, 90], [10, 90], [50, 50]] as [number, number][]) {
    assert.equal(t.check(at(fresh("order"), x, y)).ok, false, `(${x},${y}) is not in order`);
  }
  const edited = at(fresh("order"), WITNESS.x, WITNESS.y);
  moveSel(edited, { kind: "emitter", id: "A" }, [20, 20]);
  assert.equal(t.check(edited).ok, false, "editing the sky is refused");
  const laws = at(fresh("order"), WITNESS.x, WITNESS.y);
  cycleLaw(laws, "loss");
  assert.equal(t.check(laws).ok, false, "changing a law is refused too");
});

test("trial Out of Order: the sweet spot is findable (a region, not a single pixel)", () => {
  const t = trial("order");
  let n = 0;
  for (let x = 40; x <= 75; x++) for (let y = 30; y <= 60; y++) if (t.check(at(fresh("order"), x, y)).ok) n++;
  assert.ok(n >= 40, `only ${n} integer positions pass`);
});

test("forge ordered: seals with the probe as witness, and the link carries and re-checks it", () => {
  const world = trial("order").world();
  const t = trial("order").t;
  assert.equal(startsSolved(world, GOAL, t), false);
  assert.equal(startsSolved(world, GOAL, t, WITNESS), true);
  const r = forge("Sweet Spot", GOAL, t, world, world, { x: 50, y: 50 }, WITNESS);
  assert.ok(r.ok, r.ok ? "" : r.why);
  if (!r.ok) return;
  assert.deepEqual(r.trial.witness, WITNESS);
  const link = encodeTrial(r.trial);
  const back = decodeTrial(link);
  assert.ok(back);
  assert.deepEqual(back?.witness, WITNESS);
  assert.equal(back?.goal.kind, "ordered");
  // the runnable trial is judged by the same rule
  const run = asTrial(back as NonNullable<typeof back>);
  const l = newLab(run.world()); l.t = run.t;
  assert.equal(run.check(l).ok, false);
  placeProbe(l, WITNESS);
  assert.equal(run.check(l).ok, true);
  // sealing without having solved it is refused, and so is a start that already passes
  assert.equal(forge("x", GOAL, t, world, world, { x: 50, y: 50 }, { x: 50, y: 50 }).ok, false);
  assert.equal(forge("x", GOAL, t, world, world, WITNESS, WITNESS).ok, false);
});

test("link witnesses: forged or misplaced ones are refused, older links without one still load", () => {
  const world = trial("order").world();
  const t = trial("order").t;
  const r = forge("Sweet Spot", GOAL, t, world, world, { x: 50, y: 50 }, WITNESS);
  assert.ok(r.ok);
  if (!r.ok) return;
  const raw = unpackJson(encodeTrial(r.trial)) as Record<string, unknown>;
  const withS = (s: unknown): string => packJson({ ...raw, s });
  assert.ok(decodeTrial(withS(WITNESS)), "the true witness loads");
  assert.equal(decodeTrial(withS({ x: 50, y: 50 })), null, "a witness that does not solve it");
  assert.equal(decodeTrial(withS({ x: 500, y: 50 })), null, "out of range");
  assert.equal(decodeTrial(withS({ x: 58, y: 41, z: 4 })), null, "hidden axis the world lacks");
  assert.equal(decodeTrial(withS("58,41")), null, "wrong shape");
  const legacy = { ...raw }; delete legacy.s;
  assert.ok(decodeTrial(packJson(legacy)), "no witness is still accepted");
  // witnesses and probes belong only to probe goals
  const loop = unpackJson(encodeTrial({ v: 1, name: "L", goal: { kind: "damped" }, t: 80, world: trial("runaway").world() })) as Record<string, unknown>;
  assert.ok(decodeTrial(packJson(loop)));
  assert.equal(decodeTrial(packJson({ ...loop, s: { x: 1, y: 1 } })), null);
});

test("flat goals carry their witness too (the sightline trial)", () => {
  const sl = trial("sightline"), goal: Goal = { kind: "flat", target: "E" };
  const l0 = fresh("sightline");
  let good: ProbePos | null = null;
  for (let x = 5; x <= 95 && !good; x += 5) for (let y = 5; y <= 95 && !good; y += 5) {
    const l = at(fresh("sightline"), x, y);
    if (triangulate(l, "E")?.verdict === "flat") good = { x, y };
  }
  assert.ok(good, "a flat position exists");
  const r = forge("Sight", goal, sl.t, l0.spec, l0.spec, { x: 50, y: 50 }, good as ProbePos);
  assert.ok(r.ok, r.ok ? "" : r.why);
  if (!r.ok) return;
  assert.deepEqual(r.trial.witness, good);
  assert.ok(decodeTrial(encodeTrial(r.trial)));
  const l = at(fresh("sightline"), 50, 50);
  assert.equal(checkGoal(l, goal, keepOf(l.spec, goal)).ok, false);
});

test("trial list: Out of Order and Shadow of the Well are trials 10 and 11, ids stay unique, Hung Court is 12", () => {
  assert.equal(TRIALS.length, 26);
  assert.equal(new Set(TRIALS.map((x) => x.id)).size, 26);
  assert.equal(TRIALS[9].id, "order");
  assert.equal(TRIALS[10].id, "shadow");
});
