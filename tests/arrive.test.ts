import test from "node:test";
import assert from "node:assert/strict";
import { march } from "../src/core/strata/index.js";
import { LAWFUL, arriveRegimes, arriveTag, limitAt, validateArrive } from "../src/core/laws/index.js";
import type { ArriveDef } from "../src/core/laws/index.js";
import { buildTree, decodeWorld, defaultWorld, encodeWorld, lawsOf, parseWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { cycleArrive, cycleLaw, clearArrive, newLab, perceived, pruneArrive, rebuild, resetLaws, setArrive, arrivalAt, emissionsUpTo } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court, fastestEver, overLimit, speedRange } from "../src/lab/court.js";
import { arriveKeepBroken, briefOf, checkGoal, forge, goalProblems, keepOf } from "../src/lab/forge.js";

const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b} (eps ${eps})`);
const withArrive = (a: ArriveDef, laws: Partial<typeof LAWFUL> = {}): WorldSpec => {
  const w = defaultWorld();
  w.arrive = a;
  if (Object.keys(laws).length > 0) w.laws = { ...LAWFUL, ...laws };
  return w;
};
const root = (p: [number, number]) => ({ domain: "root", pos: p });
const arr = (spec: WorldSpec, from: { domain: string; pos: [number, number] }, tl: number, to: [number, number]) =>
  march(buildTree(spec), from, tl, root(to), { maxStep: 0.5 }).rootTime;

test("arrive: validation and link round-trip; old worlds carry no key", () => {
  assert.deepEqual(validateArrive({ t: 60, time: "global" }), []);
  assert.deepEqual(validateArrive({ t: 60, limit: null }), []);
  for (const bad of [{}, { t: 60 }, { t: 1, time: "global" }, { t: 999, time: "global" }, { t: 60, time: "nope" }, { t: 60, medium: 3 },
    { t: 60, limit: -1 }, { t: 60, limit: 1e9 }, null, 5, { t: NaN, time: "local" }]) {
    assert.ok(validateArrive(bad).length > 0, JSON.stringify(bad));
  }
  assert.ok(validateArrive({ t: 60, time: "local" }, LAWFUL).length > 0, "a change that changes nothing is refused");
  assert.ok(validateArrive({ t: 60, limit: null }, LAWFUL).length > 0, "lifting a limit that is not declared changes nothing");
  assert.deepEqual(validateArrive({ t: 60, limit: null }, { ...LAWFUL, limit: 2 }), []);
  const w = withArrive({ t: 60, time: "global", medium: "uniform", limit: 2 });
  assert.deepEqual(validate(w), []);
  const back = decodeWorld(encodeWorld(w));
  assert.deepEqual(back, w);
  assert.equal(encodeWorld(defaultWorld()).includes("arrive"), false);
  assert.equal(decodeWorld(encodeWorld(defaultWorld()))?.arrive, undefined);
  const lifted = withArrive({ t: 40, limit: null }, { limit: 4 });
  assert.deepEqual(decodeWorld(encodeWorld(lifted))?.arrive, { t: 40, limit: null });
  const bad = clone(w); bad.arrive = { t: 60 } as ArriveDef;
  assert.equal(parseWorld(bad), null);
  assert.ok(encodeWorld(w).length < 1500, "link stays compact");
  assert.deepEqual(arriveRegimes(LAWFUL, undefined).length, 1);
  assert.equal(arriveTag({ t: 5, time: "global", limit: null }), "TIME→GLOBAL · LIMIT→OFF");
});

test("arrive TIME: local -> global switches the clock rates at T, continuously; global -> local the other way", () => {
  const T = 50;
  const w = withArrive({ t: T, time: "global" });
  const tree = buildTree(w), plain = buildTree(defaultWorld());
  const d1 = tree.get("d1"), p1 = plain.get("d1");
  for (const t of [1, 10, 29, 31, 49.9]) near(tree.rateToRoot(d1, t), plain.rateToRoot(p1, t));
  for (const t of [50.1, 60, 120, 230]) near(tree.rateToRoot(d1, t), 1);
  for (const t of [0, 20, 49.999, 50, 51, 100, 239]) near(tree.toRootTime("d1", tree.toLocalTime("d1", t)), t, 1e-9);
  // local time is continuous across T and ticks at the root rate after it
  near(tree.toLocalTime("d1", T + 10) - tree.toLocalTime("d1", T), 10);
  assert.ok(tree.toLocalTime("d1", T) > T, "domain d1 ran fast until T");
  // reverse: global until T, then the world's own drifting clocks
  const g = withArrive({ t: T, time: "local" }, { time: "global" });
  const tg = buildTree(g), dg = tg.get("d1");
  for (const t of [1, 20, 49.9]) near(tg.rateToRoot(dg, t), 1);
  // the drift schedule (rate 3, then 1.5 from parent time 30) is a function of parent time: global time only masked it
  for (const t of [50.1, 60, 120, 230]) near(tg.rateToRoot(dg, t), 1.5);
  assert.equal(tg.toLocalTime("d1", T), T);
  for (const t of [0, 20, 49.999, 50, 51, 100, 239]) near(tg.toRootTime("d1", tg.toLocalTime("d1", t)), t, 1e-9);
});

test("arrive TIME: nested domains stay consistent (clock composition across the change)", () => {
  const w = defaultWorld();
  w.domains.push({ id: "m1", parent: "d1", origin: [0, 0], scale: 4, extent: 4, echoSpeed: 24, rate: 2, shearMin: null, changes: [[40, 3]] });
  w.arrive = { t: 45, time: "global" };
  const tree = buildTree(w), m = tree.get("m1");
  for (const t of [10, 44.9]) assert.ok(tree.rateToRoot(m, t) > 1);
  for (const t of [45.1, 90, 200]) near(tree.rateToRoot(m, t), 1);
  for (const t of [0, 30, 44.99, 45, 46, 100, 239]) near(tree.toRootTime("m1", tree.toLocalTime("m1", t)), t, 1e-8);
  validate(w);
  assert.deepEqual(validate(w), []);
});

test("arrive MEDIUM: strata -> uniform is a gate in time; the uniform side equals a uniform-from-the-start world", () => {
  const T = 40;
  const w = withArrive({ t: T, medium: "uniform" });
  const tree = buildTree(w);
  const strata = buildTree(defaultWorld());
  const uni = buildTree({ ...defaultWorld(), laws: { ...LAWFUL, medium: "uniform" } });
  const pts: [number, number][] = [[72, 34], [75, 36], [30, 58], [24, 62], [10, 10], [60, 90]];
  for (const p of pts) {
    for (const t of [0, 10, 39.99]) near(tree.speedAt(p, t), strata.speedAt(p, t));
    for (const t of [40, 41, 100, 220]) near(tree.speedAt(p, t), uni.speedAt(p, t));
  }
  // the well is slow before T and not after
  assert.ok(tree.speedAt([72, 34], 10) < 0.3 * 6 && Math.abs(tree.speedAt([72, 34], 60) - 6) < 1e-9);
  // reverse direction: uniform first, strata after
  const r = buildTree(withArrive({ t: T, medium: "strata" }, { medium: "uniform" }));
  for (const p of pts) {
    for (const t of [0, 39.99]) near(r.speedAt(p, t), uni.speedAt(p, t));
    for (const t of [40, 150]) near(r.speedAt(p, t), strata.speedAt(p, t));
  }
  // laneSpeed follows the gate and never includes shear
  const d2 = tree.get("d2");
  near(tree.laneSpeed(d2, 10), 6 * tree.rateToRoot(d2, 10));
});

test("arrive: pulses launched after T arrive exactly as in the world that was always in the new regime", () => {
  const T = 30;
  const probe: [number, number] = [90, 20];
  const cases: [ArriveDef, Partial<typeof LAWFUL>, WorldSpec][] = [
    [{ t: T, medium: "uniform" }, {}, { ...defaultWorld(), laws: { ...LAWFUL, medium: "uniform" } }],
    [{ t: T, time: "global" }, {}, { ...defaultWorld(), laws: { ...LAWFUL, time: "global" } }],
    [{ t: T, time: "global", medium: "uniform" }, {}, { ...defaultWorld(), laws: { ...LAWFUL, time: "global", medium: "uniform" } }],
  ];
  for (const [a, laws, after] of cases) {
    const w = withArrive(a, laws);
    const tw = buildTree(w), ta = buildTree(after);
    // an emitter in the ROOT domain launched at root time >= T sees the new regime for its whole flight
    for (const t0 of [30, 31.7, 60, 111]) {
      const x = march(tw, root([12, 12]), t0, root(probe), { maxStep: 0.5 }).rootTime;
      const y = march(ta, root([12, 12]), t0, root(probe), { maxStep: 0.5 }).rootTime;
      near(x, y, 1e-9);
    }
  }
});

test("arrive: a pulse in flight at T is reshaped, not split: its arrival lies between the two pure regimes", () => {
  const T = 12, probe: [number, number] = [95, 40], from = root([5, 40]);
  const strata = defaultWorld();
  const uni = { ...defaultWorld(), laws: { ...LAWFUL, medium: "uniform" as const } };
  const w = withArrive({ t: T, medium: "uniform" });
  const a0 = arr(strata, from, 8, probe), a1 = arr(uni, from, 8, probe), aw = arr(w, from, 8, probe);
  assert.ok(a0 > T && 8 < T, "the pulse is still travelling when the change strikes");
  assert.ok(a1 < a0 - 1, "the uniform medium is faster here (the well is bypassed)");
  assert.ok(aw < a0 && aw > a1 - 1e-9, `mixed arrival ${aw} between ${a1} and ${a0}`);
});

test("arrive: same-source pulses are never reordered by a change (sweep over worlds, changes and chords)", () => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const kinds: ArriveDef[] = [
    { t: 25, time: "global" }, { t: 25, medium: "uniform" }, { t: 25, time: "global", medium: "uniform" },
    { t: 25, time: "local" }, { t: 25, medium: "strata" },
  ];
  let checked = 0;
  for (const a of kinds) for (let n = 0; n < 6; n++) {
    const base: Partial<typeof LAWFUL> = a.time === "local" ? { time: "global" } : a.medium === "strata" ? { medium: "uniform" } : {};
    const w = withArrive({ ...a, t: 15 + 20 * rnd() }, base);
    const from = root([rnd() * 100, rnd() * 100]), to: [number, number] = [rnd() * 100, rnd() * 100];
    if (Math.hypot(from.pos[0] - to[0], from.pos[1] - to[1]) < 10) continue;
    const tree = buildTree(w);
    let prev = -Infinity;
    for (let t0 = 0; t0 <= 60; t0 += 1.5) {
      const x = march(tree, from, t0, root(to), { maxStep: 0.25 }).rootTime;
      assert.ok(x >= prev - 1e-3, `same-source overtaking at launch ${t0}: ${x} < ${prev} (${JSON.stringify(a)})`);
      prev = Math.max(prev, x);
      checked++;
    }
  }
  assert.ok(checked > 150);
});

test("arrive: it CAN reorder pulses of different sources (some change flips a perceived order the unchanged world has)", () => {
  // search a small deterministic family for an emitter pair whose perceived order differs with and without the change
  let found = 0;
  for (let ax = 10; ax <= 90 && !found; ax += 20) for (let bx = 15; bx <= 95 && !found; bx += 20) {
    const base: WorldSpec = {
      v: 1, rootSpeed: 6,
      domains: [{ id: "w", parent: "root", origin: [50, 50], scale: 1, extent: 22, echoSpeed: 6, rate: 1, shearMin: 0.15, changes: [] }],
      emitters: [
        { id: "e1", domain: "root", pos: [ax, 50], period: 7, phase: 0, hue: 10 },
        { id: "e2", domain: "root", pos: [bx, 20], period: 7.3, phase: 1.1, hue: 200 },
      ],
    };
    const changed = clone(base); changed.arrive = { t: 20, medium: "uniform" };
    const lab0 = newLab(clone(base)), lab1 = newLab(changed);
    lab0.probe = lab1.probe = [50, 80];
    lab0.t = lab1.t = 120;
    const order = (l: Lab) => perceived(l, 8).map((p) => `${p.emission.emitter}${p.emission.k}`).join(",");
    if (order(lab0) !== order(lab1)) found++;
  }
  assert.ok(found > 0, "a medium change must be able to change who is heard first");
});

test("arrive LAB API: set / cycle / prune / reset keep the world valid and rebuild the tree", () => {
  const lab = newLab(defaultWorld());
  lab.t = 70;
  const rev0 = lab.rev;
  assert.equal(setArrive(lab), null);
  assert.deepEqual(lab.spec.arrive, { t: 70, time: "global" });
  assert.ok(lab.rev > rev0);
  assert.ok(setArrive(lab) !== null, "one change per world");
  cycleArrive(lab, "medium"); assert.equal(lab.spec.arrive?.medium, "uniform");
  const lims = [0, 0, 0, 0].map(() => { cycleArrive(lab, "limit"); return lab.spec.arrive?.limit; });
  assert.deepEqual(lims, [1.5, 2, 4, undefined], "no declared base limit: no OFF step");
  cycleArrive(lab, "time"); assert.equal(lab.spec.arrive?.time, undefined);
  cycleArrive(lab, "medium");
  assert.equal(lab.spec.arrive, undefined, "a change that changes nothing disappears");
  assert.deepEqual(validate(lab.spec), []);
  // with a declared base limit the cycle ends in OFF
  const l2 = newLab({ ...defaultWorld(), laws: { ...LAWFUL, limit: 4 } });
  l2.t = 50; setArrive(l2);
  const seq = [0, 0, 0, 0, 0].map(() => { cycleArrive(l2, "limit"); return l2.spec.arrive?.limit; });
  assert.deepEqual(seq, [1.5, 2, null, undefined, 1.5]);
  assert.deepEqual(validate(l2.spec), []);
  // moving the base laws under the change prunes what no longer changes
  const l3 = newLab(defaultWorld()); l3.t = 50; setArrive(l3);
  cycleLaw(l3, "time"); // base time -> global: the change (-> global) is now redundant
  assert.equal(l3.spec.arrive, undefined);
  const l4 = newLab(withArrive({ t: 50, time: "global", medium: "uniform" }));
  cycleLaw(l4, "medium"); // base medium -> uniform: only TIME remains
  assert.deepEqual(l4.spec.arrive, { t: 50, time: "global" });
  resetLaws(l4); assert.equal(l4.spec.arrive, undefined);
  l4.spec.arrive = { t: 20, time: "global" }; pruneArrive(l4.spec); assert.ok(l4.spec.arrive);
  clearArrive(l4); assert.equal(l4.spec.arrive, undefined);
  // scrub time is clamped into 5..240
  const l5 = newLab(defaultWorld()); l5.t = 0; setArrive(l5); assert.equal(l5.spec.arrive?.t, 5);
});

test("arrive: the probe hears a different timeline after the change, and the cache follows the revision", () => {
  const lab = newLab(defaultWorld());
  lab.t = 100;
  const before = emissionsUpTo(lab, 100, 3).map((e) => arrivalAt(lab, e));
  lab.t = 30; setArrive(lab); lab.spec.arrive = { t: 30, medium: "uniform", time: "global" }; rebuild(lab);
  lab.t = 100;
  const after = emissionsUpTo(lab, 100, 3).map((e) => arrivalAt(lab, e));
  assert.notDeepEqual(before.map((x) => Math.round(x * 100)), after.map((x) => Math.round(x * 100)));
});

test("court MEDIUM: a limit that TIGHTENS at T is violated by a lane that was fine before; one that is LIFTED is not", () => {
  const base = defaultWorld(); // lane d1 carries x3 (x1.5 after its drift at 30)
  const lab = (w: WorldSpec) => { const l = newLab(w); l.t = 60; return l; };
  const ok = lab({ ...base, laws: { ...LAWFUL, limit: 4 } });
  assert.equal(court(ok).findings.find((f) => f.id === "medium")?.verdict, "permits");
  const tight = lab({ ...base, laws: { ...LAWFUL, limit: 4 }, arrive: { t: 20, limit: 2 } });
  const f = court(tight).findings.find((q) => q.id === "medium")!;
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /over the limit ×2 then/);
  assert.match(f.line, /ARRIVE t20 LIMIT→×2/);
  const o = overLimit(tight)!;
  assert.equal(o.id, "d1"); assert.equal(o.limit, 2); assert.ok(o.t >= 20);
  // the same tightened limit is fine once the clocks are global at T (lane back to x1) AND the lane only ran x3 before T... which the old limit allows
  const eased = lab({ ...base, laws: { ...LAWFUL, limit: 4 }, arrive: { t: 20, limit: 2, time: "global" } });
  assert.equal(court(eased).findings.find((q) => q.id === "medium")?.verdict, "permits", "global clocks after T bring d1 back to x1: x2 respected");
  // lifted: a base limit the lane violates only BEFORE the lift is still a violation (history counts)
  const lifted = lab({ ...base, laws: { ...LAWFUL, limit: 2 }, arrive: { t: 100, limit: null } });
  assert.equal(court(lifted).findings.find((q) => q.id === "medium")?.verdict, "violated");
  const lifted2 = lab({ ...base, laws: { ...LAWFUL, limit: 2 }, arrive: { t: 5, limit: null } });
  assert.equal(overLimit(lifted2)?.id, "d1", "t 0 is before the lift");
  assert.equal(limitAt({ ...LAWFUL, limit: 2 }, { t: 5, limit: null }, 6), undefined);
  // no ARRIVE: the old behaviour (fastestEver and the old wording) is intact
  const plain = lab({ ...base, laws: { ...LAWFUL, limit: 2 } });
  const pf = court(plain).findings.find((q) => q.id === "medium")!;
  assert.equal(pf.verdict, "violated");
  assert.match(pf.line, /^✗ d1 carries signals ×3\.00 of root: over the limit ×2$/);
  assert.equal(fastestEver(plain).id, "d1");
});

test("court MEDIUM: a medium that becomes uniform at T does not 'hold' - the strata era counts", () => {
  const w: WorldSpec = { ...defaultWorld(), laws: { ...LAWFUL, time: "global" }, arrive: { t: 30, medium: "uniform" } };
  const l = newLab(w); l.t = 60;
  const sr = speedRange(l, 60);
  assert.equal(sr.lo, sr.hi, "after T every point carries the root speed");
  const f = court(l).findings.find((q) => q.id === "medium")!;
  assert.equal(f.verdict, "permits");
  assert.match(f.line, /ARRIVE t30 MEDIUM→UNIFORM/);
  const always: WorldSpec = { ...defaultWorld(), laws: { ...LAWFUL, time: "global", medium: "uniform" } };
  const la = newLab(always); la.t = 60;
  assert.equal(court(la).findings.find((q) => q.id === "medium")?.verdict, "holds");
});

test("forge: an ARRIVE change is a measurement of a court trial; deleting or bending it is refused, repairing the lane is not", () => {
  const start: WorldSpec = { ...defaultWorld(), laws: { ...LAWFUL, limit: 4 }, arrive: { t: 20, limit: 2 } };
  const GOAL = { kind: "court" as const };
  const k = keepOf(start, GOAL);
  assert.ok(k.arrive, "derived into the keep");
  assert.deepEqual(k.arrive?.def, { t: 20, limit: 2 });
  assert.deepEqual(k.arrive?.lanes, ["d1"]);
  const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = 60; return l; };
  // intended repair: slow the fast lane to x1.5 and keep it a lane (>= x1.2)
  const fixed = clone(start);
  fixed.domains[0].rate = 1.5; fixed.domains[0].changes = [];
  const lf = labOf(fixed);
  assert.equal(arriveKeepBroken(lf, k.arrive), null);
  assert.equal(court(lf).findings.find((q) => q.id === "medium")?.verdict, "permits");
  assert.ok(forge("", GOAL, 60, start, fixed).ok, "the repaired world seals");
  const shortcuts: [string, (w: WorldSpec) => void][] = [
    ["remove the change", (w) => { delete w.arrive; }],
    ["move its time", (w) => { w.arrive = { t: 30, limit: 2 }; }],
    ["soften its limit", (w) => { w.arrive = { t: 20, limit: 4 }; }],
    ["add a flip", (w) => { w.arrive = { t: 20, limit: 2, time: "global" }; }],
    ["delete the lane", (w) => { w.domains = w.domains.filter((d) => d.id !== "d1"); w.emitters = w.emitters.filter((e) => e.domain !== "d1"); }],
    ["freeze the lane", (w) => { w.domains[0].rate = 1; w.domains[0].changes = []; }],
  ];
  for (const [name, f] of shortcuts) {
    const w = clone(fixed); f(w);
    const l = labOf(w);
    const chk = checkGoal(l, GOAL, k);
    assert.equal(chk.ok, false, `${name}: ${chk.status}`);
    assert.equal(forge("", GOAL, 60, start, w).ok, false, `forge must not seal: ${name}`);
  }
  // the brief names the measured change
  assert.match(briefOf(GOAL, k), /arrival-side change at t 20 \(LIMIT→×2\) stays/);
});

test("forge: goals that assume one signal speed are refused while ARRIVE changes the medium or clocks", () => {
  const w = withArrive({ t: 30, medium: "uniform" });
  const e = clone(w); e.emitters[0].zeta = 1;
  assert.ok(goalProblems(w, { kind: "flat", target: "e1" }).length > 0);
  assert.ok(goalProblems(e, { kind: "baseline", target: "e1" }).length > 0);
  const lim = withArrive({ t: 30, limit: 2 }, { limit: 4 });
  assert.deepEqual(goalProblems(lim, { kind: "flat", target: "e1" }), []);
});

test("arrive: edit storm on an ARRIVE world never breaks validity or the link", () => {
  const lab = newLab(defaultWorld());
  let seed = 5;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 250; i++) {
    const r = rnd();
    lab.t = Math.round(rnd() * 240);
    if (r < 0.2) setArrive(lab);
    else if (r < 0.5) cycleArrive(lab, (["time", "medium", "limit"] as const)[Math.floor(rnd() * 3)]);
    else if (r < 0.6) clearArrive(lab);
    else if (r < 0.8) cycleLaw(lab, (["time", "medium", "limit"] as const)[Math.floor(rnd() * 3)]);
    else if (r < 0.9) resetLaws(lab);
    else cycleLaw(lab, "loss");
    assert.deepEqual(validate(lab.spec), [], `invalid after step ${i}`);
    assert.ok(parseWorld(lab.spec) !== null);
    if (i % 25 === 0) assert.ok(decodeWorld(encodeWorld(lab.spec)));
  }
  assert.ok(lawsOf(lab.spec));
});
