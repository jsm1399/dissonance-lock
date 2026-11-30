import test from "node:test";
import assert from "node:assert/strict";
import { court, courtHeader, courtTime, speedRange, GRID } from "../src/lab/court.js";
import { TRIALS, courtCheck } from "../src/lab/trials.js";
import { causalOrder, newLab, rebuild, moveSel, cycleBulk } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { LAWFUL } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { defaultWorld, validate, parseWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { asTrial, checkGoal, decodeTrial, encodeTrial, forge, goalProblems, keepOf } from "../src/lab/forge.js";
import { rng } from "../src/game/rng.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
type Em = WorldSpec["emitters"][number];
const em = (o: Partial<Em> & Pick<Em, "id" | "pos">): Em => ({ domain: "root", period: 4, phase: 0, hue: 190, ...o });
const dom = (o: Omit<WorldSpec["domains"][number], "parent" | "scale" | "echoSpeed" | "changes"> & { changes?: [number, number][] }): WorldSpec["domains"][number] => ({ parent: "root", scale: 1, echoSpeed: 6, changes: [], ...o });
const find = (lab: Lab, id: string) => court(lab).findings.find((f) => f.id === id)!;
const world = (emitters: Em[], laws?: Laws, domains: WorldSpec["domains"] = []): WorldSpec => ({ v: 1, rootSpeed: 6, domains, emitters, ...(laws ? { laws } : {}) });
const trial = (id: string) => TRIALS.find((t) => t.id === id)!;
const fresh = (id: string): Lab => { const t = trial(id), l = newLab(t.world()); l.t = t.t; return l; };

test("court: the default world breaks nothing; its uneven medium is permitted, not punished", () => {
  const l = newLab(defaultWorld());
  const j = court(l);
  assert.equal(j.clean, true);
  assert.equal(j.violated, 0);
  assert.equal(find(l, "energy").verdict, "holds");
  assert.equal(find(l, "loops").verdict, "holds");
  assert.equal(find(l, "order").verdict, "holds"); // no relays
  assert.equal(find(l, "medium").verdict, "permits");
  assert.match(courtHeader(j), /NO PRINCIPLE BROKEN/);
});

test("court: every (dimension, Gauss law) pair — only 'holds' keeps ENERGY, and the line names the pair", () => {
  for (let D = 2; D <= 6; D++) for (const g of ["holds", "leaky", "runaway"] as const) {
    const l = newLab(world([em({ id: "E", pos: [30, 50] })], L({ dim: D, gauss: g })));
    const f = find(l, "energy");
    assert.equal(f.verdict, g === "holds" ? "holds" : "violated", `D${D} ${g}`);
    if (g !== "holds") assert.ok(f.line.includes(`D${D}·${g}`), f.line);
    if (g === "runaway") assert.match(f.line, /CREATES/);
    if (g === "leaky") assert.match(f.line, /DESTROYS/);
  }
});

test("court: loops — Zeno and runaway are violations, a damped or marginal loop is not, fan-out and gain>1 create energy", () => {
  const loop = (gain: number, delay: number, sep = 30): Lab => newLab(world([
    em({ id: "A", pos: [30, 50], fb: { from: "B", delay, gain } }), em({ id: "B", pos: [30 + sep, 50], fb: { from: "A", delay, gain } }),
  ]));
  assert.equal(find(loop(1.1, 0, 0), "loops").verdict, "violated");
  assert.match(find(loop(1.1, 0, 0), "loops").line, /ZENO/);
  // a zero-delay loop that shrinks each round converges (finite total): the core does not call that a violation
  assert.equal(find(loop(0.5, 0, 0), "loops").verdict, "holds");
  const run = loop(1.3, 1);
  assert.match(find(run, "loops").line, /RUNAWAY/);
  assert.equal(find(run, "energy").verdict, "violated");
  const damped = loop(0.6, 1);
  assert.equal(find(damped, "loops").verdict, "holds");
  assert.equal(find(damped, "energy").verdict, "holds");
  const fan = newLab(world([em({ id: "S", pos: [50, 10] }), em({ id: "A", pos: [20, 70], fb: { from: "S", delay: 1, gain: 0.7 } }), em({ id: "B", pos: [80, 70], fb: { from: "S", delay: 1, gain: 0.7 } })]));
  assert.equal(find(fan, "energy").verdict, "violated");
  assert.match(find(fan, "energy").line, /S fans out ×1\.40/);
  assert.equal(find(fan, "loops").verdict, "holds", "fan-out is an energy problem, not a loop");
});

const shadow = (): Lab => { const t = trial("shadow"), l = newLab(t.world()); l.t = t.t; return l; };

test("court ORDER: a witness position is real — the existing CAUSE instrument reproduces it", () => {
  const l = shadow();
  const f = find(l, "order");
  assert.equal(f.verdict, "permits");
  const m = /\((\d+),(\d+)\) hears R before S by ([\d.]+)s/.exec(f.line);
  assert.ok(m, f.line);
  moveSel(l, { kind: "probe", id: "probe" }, [Number(m[1]), Number(m[2])]);
  const co = causalOrder(l);
  assert.ok(co.pairs >= 3 && co.reversed >= 1, `CAUSE at the witness: ${co.reversed}/${co.pairs}`);
  assert.ok(Math.abs(co.worst - Number(m[3])) < 2, "lead is the same order of size");
  // and a lawful-side position the court did NOT blame reads clean
  moveSel(l, { kind: "probe", id: "probe" }, [86, 20]);
  assert.equal(causalOrder(l).reversed, 0);
});

test("court ORDER: judging never moves the live probe nor bumps the revision, and is cached", () => {
  const l = shadow();
  l.probe = [33, 44];
  const rev = l.rev;
  const a = court(l), b = court(l);
  assert.equal(a, b);
  assert.deepEqual(l.probe, [33, 44]);
  assert.equal(l.rev, rev);
});

test("court THEOREM: a uniform medium on one global clock can never reverse a cause and its effect (random relay worlds)", () => {
  const r = rng(20261130);
  const U = (a: number, b: number) => a + (b - a) * r();
  let relays = 0;
  for (let n = 0; n < 24; n++) {
    const doms: WorldSpec["domains"] = [];
    const nd = 1 + Math.floor(r() * 3);
    for (let i = 0; i < nd; i++) doms.push({ id: `d${i + 1}`, parent: "root", origin: [U(15, 85), U(15, 85)] as [number, number], scale: 1, extent: U(8, 18), echoSpeed: 6, rate: U(0.4, 3), shearMin: r() < 0.5 ? U(0.1, 0.5) : null, changes: r() < 0.5 ? [[U(20, 60), U(0.5, 3)]] : [] });
    const ems: Em[] = [em({ id: "S", pos: [U(5, 95), U(5, 95)], period: U(3, 5) })];
    const nr = 1 + Math.floor(r() * 2);
    for (let i = 0; i < nr; i++) ems.push(em({ id: `R${i + 1}`, pos: [U(5, 95), U(5, 95)], domain: "root", relay: { from: i === 0 ? "S" : "R1", delay: U(0.3, 2) } }));
    relays += nr;
    const uni = world(ems, L({ time: "global", medium: "uniform" }), doms);
    assert.deepEqual(validate(uni), []);
    const lab = newLab(uni);
    lab.t = 60;
    assert.equal(find(lab, "medium").verdict, "holds", `uniform world ${n}`);
    assert.equal(find(lab, "order").verdict, "holds", `uniform world ${n}: ${find(lab, "order").line}`);
  }
  assert.ok(relays >= 24);
});

test("court MEDIUM: the speed range is exact on known worlds", () => {
  const l = newLab(world([em({ id: "E", pos: [10, 10] })], undefined, [
    dom({ id: "f", origin: [50, 50], extent: 10, rate: 3, shearMin: null }),
    dom({ id: "w", origin: [20, 80], extent: 10, rate: 1, shearMin: 0.25 }),
  ]));
  const s = speedRange(l, 50);
  assert.equal(s.root, 6);
  assert.ok(Math.abs(s.hi - 18) < 1e-9 && Math.abs(s.lo - 1.5) < 1e-9, `${s.lo}..${s.hi}`);
  assert.match(find(l, "medium").line, /×0\.25–×3\.00/);
});

test("court INFO: with a noise law the worst channel loses fidelity, without one every channel keeps 100%", () => {
  const dom1 = [dom({ id: "w", origin: [50, 50], extent: 25, rate: 1, shearMin: 0.5 })];
  const quiet = newLab(world([em({ id: "E", pos: [10, 50] })], undefined, dom1));
  assert.equal(find(quiet, "info").verdict, "holds");
  assert.match(find(quiet, "info").line, /100%/);
  const noisy = newLab(world([em({ id: "E", pos: [10, 50] })], L({ noise: 0.06 }), dom1));
  const f = find(noisy, "info");
  assert.equal(f.verdict, "holds");
  assert.match(f.line, /E→\(\d+,\d+\) keeps \d/);
  assert.ok(!f.line.includes("keeps 100%"));
});

test("court: bulk worlds and bent worlds judge without throwing", () => {
  const b = newLab(world([em({ id: "S", pos: [10, 50] }), em({ id: "R", pos: [80, 50], relay: { from: "S", delay: 1 } })]));
  cycleBulk(b); cycleBulk(b);
  assert.ok(court(b).findings.length === 5);
  const bent = newLab(world([em({ id: "S", pos: [10, 50] }), em({ id: "R", pos: [80, 50], relay: { from: "S", delay: 1 } })], L({ path: "bent" })));
  assert.ok(court(bent).findings.length === 5);
});

test("court: the snapshot time is at least 40 s and steps by 20 s", () => {
  assert.equal(courtTime(0), 40);
  assert.equal(courtTime(59), 60);
  assert.equal(courtTime(240), 240);
  assert.equal(GRID.length, 6);
});

test("Trial 12 Hung Court: starts with ENERGY and LOOPS broken; every single fix is not enough; the full repair passes", () => {
  const t = trial("court");
  assert.equal(TRIALS.indexOf(t), 11);
  const l = fresh("court");
  assert.equal(t.check(l).ok, false);
  assert.equal(find(l, "energy").verdict, "violated");
  assert.equal(find(l, "loops").verdict, "violated");
  assert.match(t.check(l).status, /ENERGY \+ LOOPS broken/);
  assert.match(find(l, "loops").line, /ZENO/);
  const fix = (f: (l: Lab) => void): Lab => { const x = fresh("court"); f(x); rebuild(x); return x; };
  const gain = (x: Lab, id: string, g: number) => { const e = x.spec.emitters.find((q) => q.id === id); if (e?.fb) e.fb.gain = g; };
  const gauss = (x: Lab) => { x.spec.laws = L({ dim: 3 }); };
  const gains = (x: Lab) => { gain(x, "A", 0.9); gain(x, "B", 0.5); gain(x, "C", 0.4); };
  assert.equal(t.check(fix(gauss)).ok, false, "the loop and fan-out remain");
  assert.equal(t.check(fix(gains)).ok, false, "the flux law still runs away");
  assert.equal(t.check(fix((x) => { gauss(x); for (const e of x.spec.emitters) if (e.fb && e.id !== "C") e.fb.delay = 1; })).ok, false, "delaying the loop does not stop it growing");
  assert.equal(t.check(fix((x) => { gauss(x); gain(x, "A", 0.9); gain(x, "B", 0.9); })).ok, false, "fan-out of A is still 1.8");
  const solved = fix((x) => { gauss(x); gains(x); });
  assert.equal(t.check(solved).ok, true, t.check(solved).status);
  // the repair may not silence or delete a tap
  assert.equal(t.check(fix((x) => { gauss(x); gains(x); gain(x, "C", 0.1); })).ok, false);
  assert.equal(t.check(fix((x) => { gauss(x); gains(x); const c = x.spec.emitters.find((e) => e.id === "C"); if (c) delete c.fb; })).ok, false);
  assert.ok(parseWorld(t.world()));
});

test("Forge goal 'court': settable on any world, judged by the court, sealed only when start fails and repair passes", () => {
  const start = trial("court").world();
  const goal = { kind: "court" as const };
  assert.deepEqual(goalProblems(start, goal), []);
  const l = newLab(start); l.t = 40;
  assert.equal(checkGoal(l, goal, keepOf(start, goal)).ok, false);
  const fixed = JSON.parse(JSON.stringify(start)) as WorldSpec;
  fixed.laws = L({ dim: 3 });
  for (const e of fixed.emitters) if (e.fb) e.fb.gain = e.id === "A" ? 0.9 : e.id === "B" ? 0.5 : 0.4;
  const r = forge("Judge me", goal, 40, start, fixed);
  assert.ok(r.ok, r.ok ? "" : r.why);
  if (!r.ok) return;
  const back = decodeTrial(encodeTrial(r.trial));
  assert.ok(back);
  assert.equal(back?.goal.kind, "court");
  assert.equal(asTrial(r.trial).check(newLab(r.trial.world)).ok, false, "the sealed start fails as a trial");
  assert.equal(asTrial(r.trial).check(newLab(fixed)).ok, true, "the repair passes as a trial");
  const refused = forge("x", goal, 40, fixed, fixed);
  assert.equal(refused.ok, false);
  assert.equal(courtCheck(newLab(fixed), 3).ok, true);
});
