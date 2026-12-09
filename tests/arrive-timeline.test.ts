import test from "node:test";
import assert from "node:assert/strict";
import { ARRIVE_MAX, LAWFUL, arriveEra, arriveNote, arriveSpans, limitAt, regimeAt, validateArrives } from "../src/core/laws/index.js";
import type { ArriveDef } from "../src/core/laws/index.js";
import { arrivesOf, buildTree, decodeWorld, defaultWorld, encodeWorld, parseWorld, timelineOf, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { addArrive, arriveIndex, clearArrive, cycleArrive, cycleLaw, newLab, setArrive, setEpoch, toggleRevert } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { arriveKeepBroken, briefOf, keepOf } from "../src/lab/forge.js";

const A: ArriveDef = { name: "ALPHA", t: 30, until: 50, time: "global" };
const B: ArriveDef = { name: "BETA", t: 80, medium: "uniform" };
const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const withEdits = (w: WorldSpec, list: ArriveDef[]): WorldSpec => ({ ...w, arrive: list[0], ...(list.length > 1 ? { arriveLater: list.slice(1) } : {}) });

test("regimes: spans, regimeAt and limitAt follow several edits, a revert returns to the regime before it", () => {
  const sp = arriveSpans(LAWFUL, [A, B]);
  assert.deepEqual(sp.map((s) => [s.from, s.to, s.kind, s.edit]), [[0, 30, "pre", -1], [30, 50, "in", 0], [50, 80, "undone", 0], [80, Infinity, "in", 1]]);
  assert.equal(regimeAt(LAWFUL, [A, B], 40).time, "global");
  assert.equal(regimeAt(LAWFUL, [A, B], 60).time, "local");
  assert.deepEqual([regimeAt(LAWFUL, [A, B], 90).time, regimeAt(LAWFUL, [A, B], 90).medium], ["local", "uniform"]);
  assert.equal(regimeAt(LAWFUL, [A, B], 30).time, "global", "a change owns its own instant");
  const L1: ArriveDef = { t: 10, until: 20, limit: 2 }, L2: ArriveDef = { t: 40, limit: 3 }, L3: ArriveDef = { t: 90, limit: null };
  assert.deepEqual([5, 15, 25, 45, 95].map((t) => limitAt(LAWFUL, [L1, L2, L3], t)), [undefined, 2, undefined, 3, undefined]);
  assert.equal(limitAt(LAWFUL, L1, 15), 2, "a single def still works");
});

test("era tags name the right edit; one unnamed edit keeps the plain ARRIVE wording", () => {
  const era = (l0: number, l1: number) => arriveEra(LAWFUL, [A, B], l0, l1);
  assert.equal(era(10, 20), "pre-ALPHA");
  assert.equal(era(35, 45), "post-ALPHA");
  assert.equal(era(45, 55), "across-ALPHA");
  assert.equal(era(55, 70), "undone-ALPHA");
  assert.equal(era(70, 85), "across-BETA");
  assert.equal(era(85, 95), "post-BETA");
  assert.equal(arriveEra(LAWFUL, [{ t: 30, time: "global" }], 10, 20), "pre-ARRIVE");
  assert.equal(arriveEra(LAWFUL, [], 10, 20), "");
  assert.equal(arriveNote([{ t: 30, time: "global" }]), " · ARRIVE t30 TIME→GLOBAL");
  assert.match(arriveNote([A, B]), /^ · ARRIVE ALPHA t30 TIME→GLOBAL.* · BETA t80 MEDIUM→UNIFORM$/);
});

test("validation: order, overlap, names, count and what really changes", () => {
  assert.deepEqual(validateArrives([A, B], LAWFUL), []);
  assert.ok(validateArrives([A, { t: 50, medium: "uniform" }], LAWFUL).length > 0, "must strike after the undo");
  assert.deepEqual(validateArrives([A, { t: 51, medium: "uniform" }], LAWFUL), []);
  assert.ok(validateArrives([{ t: 30, time: "global" }, { t: 60, time: "global" }], LAWFUL).length > 0, "the second changes nothing on the regime it strikes");
  assert.deepEqual(validateArrives([A, { t: 60, time: "global" }], LAWFUL), [], "after a revert it does");
  assert.ok(validateArrives([{ ...A, name: "X" }, { ...B, name: "X" }], LAWFUL).some((m) => /duplicate name/.test(m)));
  assert.ok(validateArrives([{ ...A, name: "bad name" }], LAWFUL).length > 0);
  const many = Array.from({ length: ARRIVE_MAX + 1 }, (_, i): ArriveDef => ({ t: 20 + 20 * i, time: i % 2 === 0 ? "global" : "local" }));
  assert.ok(validateArrives(many, LAWFUL).length > 0);
  const w = defaultWorld(); w.arriveLater = [B];
  assert.ok(validate(w).length > 0, "later edits need a first one");
});

test("clocks: global/local stretches compose, continuity of local time holds", () => {
  const w: WorldSpec = {
    v: 1, rootSpeed: 6,
    domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 20, echoSpeed: 6, rate: 3, shearMin: null, changes: [] }],
    emitters: [{ id: "e1", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 10 }],
  };
  const t = buildTree(withEdits(w, [{ t: 30, until: 60, time: "global" }, { t: 100, time: "global" }]));
  const rate = (q: number) => t.rateToRoot(t.get("d1"), q);
  assert.deepEqual([10, 40, 70, 120].map(rate), [3, 1, 3, 1]);
  assert.equal(t.toLocalTime("d1", 30), 90);
  assert.equal(t.toLocalTime("d1", 70), 150);
  assert.equal(t.toLocalTime("d1", 100), 240);
  assert.equal(t.toLocalTime("d1", 120), 260);
  // the drift schedule is a function of parent time: global stretches mask it, and the clock resumes at the rate then in force
  const d: WorldSpec = clone(w); d.domains[0].rate = 2; d.domains[0].changes = [[50, 4]];
  const t2 = buildTree(withEdits(d, [{ t: 30, until: 70, time: "global" }]));
  const r2 = (q: number) => t2.rateToRoot(t2.get("d1"), q);
  assert.deepEqual([20, 40, 60, 80].map(r2), [2, 1, 1, 4]);
});

test("medium: the gate follows every edit (uniform windows and a permanent change)", () => {
  const w: WorldSpec = {
    v: 1, rootSpeed: 6,
    domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 25, echoSpeed: 6, rate: 1, shearMin: 0.05, changes: [] }],
    emitters: [{ id: "e1", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 10 }],
  };
  const t = buildTree(withEdits(w, [{ t: 40, until: 70, medium: "uniform" }, { t: 100, medium: "uniform" }]));
  const c = t.get("d1").centerRoot;
  const v = (q: number) => t.speedAt(c, q);
  assert.ok(v(10) < 0.5 && v(80) < 0.5, "strata where the medium is not uniform");
  assert.ok(Math.abs(v(50) - 6) < 1e-9 && Math.abs(v(120) - 6) < 1e-9, "root speed inside the uniform stretches");
  // a medium that starts uniform and is made strata again
  const u = buildTree({ ...withEdits(w, [{ t: 60, medium: "strata" }]), laws: { ...LAWFUL, medium: "uniform" } });
  assert.ok(Math.abs(u.speedAt(u.get("d1").centerRoot, 10) - 6) < 1e-9 && u.speedAt(u.get("d1").centerRoot, 70) < 0.5);
});

test("links: old single-change links decode as before; several changes round-trip with names; bad later edits are refused", () => {
  const old = JSON.stringify({ ...defaultWorld(), arrive: { t: 30, until: 60, time: "global" } });
  const o = parseWorld(old);
  assert.ok(o);
  assert.deepEqual(o?.arrive, { t: 30, until: 60, time: "global" });
  assert.equal(o?.arriveLater, undefined);
  assert.equal(decodeWorld(encodeWorld(o as WorldSpec))?.arriveLater, undefined);
  const w = withEdits(defaultWorld(), [A, B, { name: "GAMMA", t: 120, limit: 3 }]);
  assert.deepEqual(validate(w), []);
  const back = decodeWorld(encodeWorld(w));
  assert.ok(back);
  assert.deepEqual(arrivesOf(back as WorldSpec), [A, B, { name: "GAMMA", t: 120, limit: 3 }]);
  const bad1 = JSON.parse(JSON.stringify(w)); bad1.arriveLater = "x";
  assert.equal(parseWorld(bad1), null);
  const bad2 = JSON.parse(JSON.stringify(w)); bad2.arriveLater = [{ t: 50, medium: "uniform" }];
  assert.equal(parseWorld(bad2), null, "overlaps the first edit's window");
  // the unified timeline lists flux and arrival edits together by strike time
  const ml = newLab(withEdits(defaultWorld(), [A]));
  ml.t = 70; setEpoch(ml);
  assert.deepEqual(timelineOf(ml.spec).map((e) => `${e.kind}@${e.t}`), ["arrival@30", "flux@70"]);
});

test("lab: edits strike in order, get stable names, and every knob is measured against the regime it strikes on", () => {
  const lab = newLab(defaultWorld());
  lab.t = 40; assert.equal(setArrive(lab), null);
  assert.equal(arrivesOf(lab.spec)[0].name, undefined, "a lone edit stays unnamed");
  lab.t = 40; assert.match(addArrive(lab) ?? "", /scrub past t40/);
  lab.t = 100; assert.equal(addArrive(lab), null);
  assert.deepEqual(arrivesOf(lab.spec).map((a) => [a.name, a.t, a.time]), [["ALPHA", 40, "global"], ["BETA", 100, "local"]]);
  lab.t = 100; assert.ok(addArrive(lab), "needs a second after the last strike");
  lab.t = 150; assert.equal(addArrive(lab), null);
  lab.t = 200; assert.equal(addArrive(lab), null);
  lab.t = 230; assert.match(addArrive(lab) ?? "", /at most 4/);
  assert.deepEqual(arrivesOf(lab.spec).map((a) => a.name), ["ALPHA", "BETA", "GAMMA", "DELTA"]);
  assert.deepEqual(validate(lab.spec), []);
  lab.t = 0; assert.equal(arriveIndex(lab), 0);
  lab.t = 100; assert.equal(arriveIndex(lab), 1);
  lab.t = 175; assert.equal(arriveIndex(lab), 2);
  // BETA: add a limit, drop its TIME flip; GAMMA (TIME→global) then changes nothing on the regime it strikes on and goes
  lab.t = 100;
  cycleArrive(lab, "limit");
  assert.equal(arrivesOf(lab.spec)[1].limit, 1.5);
  cycleArrive(lab, "time");
  assert.deepEqual(arrivesOf(lab.spec).map((a) => a.name), ["ALPHA", "BETA", "DELTA"]);
  assert.deepEqual(validate(lab.spec), []);
  lab.t = 0; clearArrive(lab);
  assert.deepEqual(arrivesOf(lab.spec).map((a) => a.name), ["BETA"], "with ALPHA gone DELTA (TIME→local) strikes on a local regime and changes nothing");
  assert.deepEqual(validate(lab.spec), []);
  // a base law that moves under the edits prunes them in order
  const l2 = newLab(withEdits(defaultWorld(), [{ t: 30, time: "global" }, { t: 80, time: "local" }]));
  cycleLaw(l2, "time"); // base TIME is now global: the first edit changes nothing; the second still does
  assert.deepEqual(arrivesOf(l2.spec).map((a) => [a.t, a.time]), [[80, "local"]]);
});

test("lab: REVERT respects the next change; removing a revert can make a later change redundant", () => {
  const lab = newLab(withEdits(defaultWorld(), [{ name: "ALPHA", t: 40, time: "global" }, { name: "BETA", t: 100, medium: "uniform" }]));
  lab.t = 99.6; assert.match(toggleRevert(lab) ?? "", /before the next change \(t100\)/);
  lab.t = 70; assert.equal(toggleRevert(lab), null);
  assert.equal(arrivesOf(lab.spec)[0].until, 70);
  assert.equal(arrivesOf(lab.spec).length, 2);
  // with ALPHA undone, BETA (TIME→local) changes nothing: it is removed
  const l2 = newLab(withEdits(defaultWorld(), [{ name: "ALPHA", t: 40, until: 70, time: "global" }, { name: "BETA", t: 100, time: "global" }]));
  l2.t = 70; assert.match(toggleRevert(l2) ?? "", /redundant/);
  assert.deepEqual(arrivesOf(l2.spec).map((a) => a.name), ["ALPHA"]);
  assert.deepEqual(validate(l2.spec), []);
});

// ---- Court ----
const relayWorld = (list: ArriveDef[], base: Partial<typeof LAWFUL> = {}): WorldSpec => withEdits({
  v: 1, rootSpeed: 6,
  domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 25, echoSpeed: 6, rate: 1, shearMin: 0.05, changes: [] }],
  emitters: [
    { id: "S", domain: "root", pos: [10, 50], period: 4, phase: 0, hue: 10 },
    { id: "R", domain: "root", pos: [50, 10], period: 4, phase: 0, hue: 40, relay: { from: "S", delay: 0.3 } },
  ],
  ...(Object.keys(base).length > 0 ? { laws: { ...LAWFUL, ...base } } : {}),
}, list);
const finding = (w: WorldSpec, id: string, t = 240) => { const l: Lab = newLab(w); l.t = t; return court(l).findings.find((f) => f.id === id)!; };

test("court ORDER samples every regime and names the edit whose era the reversal lives in", () => {
  // uniform medium: order cannot scramble, except while BETA makes the medium strata again
  const w = relayWorld([{ name: "ALPHA", t: 40, time: "global" }, { name: "BETA", t: 120, until: 160, medium: "strata" }], { medium: "uniform" });
  const f = finding(w, "order");
  assert.equal(f.verdict, "permits", f.line);
  assert.match(f.line, /(post|across)-BETA$/, f.line);
  // without that window nothing reverses at any scrub time
  const calm = relayWorld([{ name: "ALPHA", t: 40, time: "global" }, { name: "BETA", t: 120, until: 160, time: "local" }], { medium: "uniform" });
  for (const t of [30, 240]) assert.equal(finding(calm, "order", t).verdict, "holds");
  // a reversal in the base regime is named by the first edit
  const pre = finding(relayWorld([{ name: "ALPHA", t: 150, medium: "uniform" }, { name: "BETA", t: 200, time: "global" }]), "order");
  assert.equal(pre.verdict, "permits");
  assert.match(pre.line, /(pre|across)-ALPHA$/, pre.line);
});

test("court MEDIUM: the limit in force at each moment is judged, and every edit is named", () => {
  const base = defaultWorld(); // d1 carries signals x3 until parent time 30, then x1.5
  const bad = withEdits(base, [{ name: "ALPHA", t: 10, until: 20, limit: 2 }, { name: "BETA", t: 60, limit: 4 }]);
  const f = finding(bad, "medium", 60);
  assert.equal(f.verdict, "violated", f.line);
  assert.match(f.line, /over the limit ×2 then/);
  assert.match(f.line, /ARRIVE ALPHA t10 LIMIT→×2.*· BETA t60 LIMIT→×4/);
  const ok = withEdits(base, [{ name: "ALPHA", t: 40, limit: 2 }, { name: "BETA", t: 100, limit: 4 }]);
  const g = finding(ok, "medium", 60);
  assert.notEqual(g.verdict, "violated", g.line);
  assert.match(g.line, /ARRIVE ALPHA t40/);
});

test("forge: every measured arrival edit stays; an extra one is refused", () => {
  const start: WorldSpec = withEdits({ ...defaultWorld(), laws: { ...LAWFUL, limit: 4 } }, [{ name: "ALPHA", t: 20, limit: 2 }, { name: "BETA", t: 150, limit: 3 }]);
  const GOAL = { kind: "court" as const };
  const k = keepOf(start, GOAL);
  assert.deepEqual(k.arrive?.def, { name: "ALPHA", t: 20, limit: 2 });
  assert.deepEqual(k.arrive?.later, [{ name: "BETA", t: 150, limit: 3 }]);
  assert.deepEqual(k.arrive?.lanes, ["d1"]);
  const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = 60; return l; };
  assert.equal(arriveKeepBroken(labOf(start), k.arrive), null);
  const lost = clone(start); delete lost.arriveLater;
  assert.match(arriveKeepBroken(labOf(lost), k.arrive) ?? "", /t 150/);
  const moved = clone(start); moved.arriveLater = [{ name: "BETA", t: 150, limit: 4 }];
  assert.match(arriveKeepBroken(labOf(moved), k.arrive) ?? "", /stays/);
  const extra = clone(start); extra.arriveLater = [...(extra.arriveLater ?? []), { name: "GAMMA", t: 200, time: "global" }];
  assert.match(arriveKeepBroken(labOf(extra), k.arrive) ?? "", /do not add another/);
  assert.match(briefOf(GOAL, k), /t 20 \(LIMIT→×2\) stays, and so does the 1 later one \(t 150 LIMIT→×3\)/);
});
