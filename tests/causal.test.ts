import test from "node:test";
import assert from "node:assert/strict";
import { TRIALS, CAUSE_PAIRS } from "../src/lab/trials.js";
import { asTrial, briefOf, decodeTrial, encodeTrial, forge, goalProblems, isProbeGoal, keepOf, placeProbe, startsSolved } from "../src/lab/forge.js";
import type { Goal } from "../src/lab/forge.js";
import { causalOrder, moveSel, newLab, toggleCut } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { packJson, unpackJson } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const trial = (id: string) => TRIALS.find((t) => t.id === id)!;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const fresh = (): Lab => { const t = trial("shadow"), l = newLab(t.world()); l.t = t.t; if (t.probe) placeProbe(l, t.probe); return l; };
const at = (x: number, y: number): Lab => { const l = fresh(); placeProbe(l, { x, y }); return l; };
const GOAL: Goal = { kind: "causal" };
const START = { x: 86, y: 48 }, WITNESS = { x: 86, y: 20 };

const uniform = (): WorldSpec => ({
  v: 1, rootSpeed: 6, domains: [],
  emitters: [
    { id: "S", domain: "root", pos: [12, 50], period: 4, phase: 0.5, hue: 190 },
    { id: "R", domain: "root", pos: [50, 10], period: 4, phase: 0, hue: 40, relay: { from: "S", delay: 1 } },
  ],
});

test("causalOrder: in a uniform medium an effect can never beat its cause (triangle inequality)", () => {
  let pairs = 0;
  for (let x = 5; x <= 95; x += 10) for (let y = 5; y <= 95; y += 10) {
    const l = newLab(uniform()); l.t = 80; placeProbe(l, { x, y });
    const c = causalOrder(l);
    assert.equal(c.reversed, 0, `(${x},${y})`);
    assert.equal(c.worst, 0);
    pairs += c.pairs;
  }
  assert.ok(pairs > 100, "the probes did hear cause-effect pairs");
});

test("causalOrder: a slow well on the direct chord reverses cause and effect, and the numbers are consistent", () => {
  const c = causalOrder(at(START.x, START.y));
  assert.ok(c.pairs >= CAUSE_PAIRS && c.reversed === c.pairs, JSON.stringify(c));
  assert.ok(c.worst > 3, "the effect leads by seconds, not by the margin");
  for (const [x, y] of [[10, 10], [86, 20], [30, 80], [50, 90]] as [number, number][]) {
    const q = causalOrder(at(x, y));
    assert.ok(q.reversed <= q.pairs && (q.reversed > 0) === (q.worst > 0), `(${x},${y}) ${JSON.stringify(q)}`);
  }
  assert.equal(causalOrder(at(86, 20)).reversed, 0, "north of the well the order is lawful");
});

test("causalOrder: cutting the cause removes the pair (nothing to order)", () => {
  const l = at(START.x, START.y);
  const before = causalOrder(l).pairs;
  for (let k = 1; k <= 40; k++) toggleCut(l, "S", k);
  assert.ok(causalOrder(l).pairs < before);
});

test("trial Shadow of the Well: starts reversed, the lawful side passes, the sky is locked", () => {
  const t = trial("shadow");
  assert.deepEqual(t.probe, START);
  assert.equal(t.check(fresh()).ok, false);
  assert.equal(t.check(at(WITNESS.x, WITNESS.y)).ok, true, t.check(at(WITNESS.x, WITNESS.y)).status);
  let n = 0;
  for (let x = 60; x <= 95; x += 2) for (let y = 5; y <= 95; y += 2) if (t.check(at(x, y)).ok) n++;
  assert.ok(n >= 100, `only ${n} sampled positions pass`);
  const edited = at(WITNESS.x, WITNESS.y);
  moveSel(edited, { kind: "emitter", id: "R" }, [50, 20]);
  assert.equal(t.check(edited).ok, false, "editing the sky is refused");
});

test("forge causal: needs a relay; seals, round-trips and re-checks its witness", () => {
  assert.equal(isProbeGoal(GOAL), true);
  const w = trial("shadow").world(), t = trial("shadow").t;
  assert.deepEqual(goalProblems(w, GOAL), []);
  const noRelay = clone(w); noRelay.emitters = noRelay.emitters.filter((e) => !e.relay);
  assert.ok(goalProblems(noRelay, GOAL).length > 0);
  const bent = clone(w); bent.laws = { time: "local", medium: "strata", dim: 2, loss: 0, noise: 0, gauss: "holds", path: "bent" };
  assert.deepEqual(goalProblems(bent, GOAL), [], "bent paths are judged on solved Fermat fields (v1.63)");
  assert.ok(briefOf(GOAL, keepOf(w, GOAL)).includes("cause"));
  assert.equal(startsSolved(w, GOAL, t, START), false);
  assert.equal(startsSolved(w, GOAL, t, WITNESS), true);
  const r = forge("Shadow", GOAL, t, w, w, START, WITNESS);
  assert.ok(r.ok, r.ok ? "" : r.why);
  if (!r.ok) return;
  const link = encodeTrial(r.trial);
  const back = decodeTrial(link);
  assert.ok(back);
  assert.deepEqual(back?.witness, WITNESS);
  const raw = unpackJson(link) as Record<string, unknown>;
  assert.equal(decodeTrial(packJson({ ...raw, s: START })), null, "a witness that does not solve it is refused");
  assert.equal(decodeTrial(packJson({ ...raw, p: WITNESS })), null, "a start that already passes is refused");
  const run = asTrial(back as NonNullable<typeof back>);
  const l = newLab(run.world()); l.t = run.t; placeProbe(l, START);
  assert.equal(run.check(l).ok, false);
  placeProbe(l, WITNESS);
  assert.equal(run.check(l).ok, true);
  assert.equal(forge("x", GOAL, t, w, w, START, START).ok, false, "unsolved");
});
