import test from "node:test";
import assert from "node:assert/strict";
import { fermatField, sampleField } from "../src/core/strata/index.js";
import { LAWFUL } from "../src/core/laws/index.js";
import type { ArriveDef } from "../src/core/laws/index.js";
import { buildTree } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { arrivalAt, emissionsUpTo, fieldOf, isBent, newLab, pumpFields, rayAt } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";

const BOX_MIN = [0, 0], BOX_MAX = [100, 100];
type Path = "straight" | "bent";

/** root speed 6, one deep well at (50,50), one fast lane at (20,20); the arrival edit and the path law are chosen per test */
const world = (arrive: ArriveDef | undefined, path: Path = "bent", laws: Partial<typeof LAWFUL> = {}): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [
    { id: "w", parent: "root", origin: [50, 50], scale: 1, extent: 15, echoSpeed: 6, rate: 1, shearMin: 0.2, changes: [] },
    { id: "f", parent: "root", origin: [20, 20], scale: 1, extent: 10, echoSpeed: 6, rate: 3, shearMin: null, changes: [] },
  ],
  emitters: [{ id: "e1", domain: "root", pos: [10, 50], period: 7, phase: 0, hue: 10 }],
  laws: { ...LAWFUL, path, ...laws },
  ...(arrive ? { arrive } : {}),
});

const solve = (lab: Lab): void => { let g = 0; while (pumpFields(lab, 1e6) > 0 && g++ < 10) { /* solve everything */ } };

const EDITS: [string, ArriveDef][] = [
  ["medium → uniform at t30", { t: 30, medium: "uniform" }],
  ["time → global at t30", { t: 30, time: "global" }],
  ["medium → uniform at t30 spreading ×1 from the source", { t: 30, medium: "uniform", front: { x: 10, y: 50, speed: 6 } }],
  ["medium → uniform t30, undone t70", { t: 30, until: 70, medium: "uniform" }],
];

test("bent + ARRIVE: the Fermat field follows the regime in force (uniform after the strike = straight light line)", () => {
  const spec = world({ t: 30, medium: "uniform" });
  const tree = buildTree(spec);
  const em = { domain: "root", pos: [10, 50] };
  // launched after the strike: the world is uniform, so every cell arrives at launch + d / speed (grid-limited)
  const f = fermatField(tree, em, 42, BOX_MIN, BOX_MAX, 40);
  for (const p of [[90, 50], [60, 80], [50, 50], [70, 90], [85, 15]] as [number, number][]) {
    const d = Math.hypot(p[0] - 10, p[1] - 50), want = 42 + d / 6, got = sampleField(f, BOX_MIN, BOX_MAX, p);
    assert.ok(got >= want - 0.2 && got <= want * 1.03, `${p}: ${got.toFixed(2)} vs light line ${want.toFixed(2)}`);
  }
  // launched before the strike: the well still slows the first part, so the field is later than the light line
  const g = fermatField(tree, em, 0, BOX_MIN, BOX_MAX, 40);
  assert.ok(sampleField(g, BOX_MIN, BOX_MAX, [90, 50]) > 80 / 6 + 0.5);
});

test("bent + ARRIVE: a bent arrival never beats the light line and never loses to the chord, under every kind of edit", () => {
  for (const [name, a] of EDITS) {
    const lab = newLab(world(a));
    assert.ok(isBent(lab), name);
    lab.t = 90;
    for (const p of [[90, 50], [75, 80], [50, 20], [20, 88]] as [number, number][]) {
      lab.probe = p; lab.arrivals.clear(); lab.rays.clear(); lab.bent.clear();
      solve(lab);
      for (const em of emissionsUpTo(lab, 90, 4)) {
        const chord = rayAt(lab, em).rootTime, got = arrivalAt(lab, em);
        const d = Math.hypot(p[0] - 10, p[1] - 50);
        assert.ok(got <= chord + 1e-9, `${name} ${p}: bent ${got} > chord ${chord}`);
        // no medium here carries signals faster than the fast lane's x3 root speed
        assert.ok(got - em.launchRoot >= d / (6 * 3) - 0.3, `${name} ${p}: faster than the fastest lane`);
      }
    }
  }
});

test("bent + ARRIVE: pulses of one source never reorder at the probe (swept, tolerance 0.05 s of grid)", () => {
  for (const [name, a] of EDITS) {
    const lab = newLab(world(a));
    lab.t = 120;
    for (const p of [[90, 50], [75, 80], [50, 20], [20, 88], [60, 55]] as [number, number][]) {
      lab.probe = p; lab.arrivals.clear(); lab.rays.clear(); lab.bent.clear();
      solve(lab);
      const ems = emissionsUpTo(lab, 120, 12).sort((x, y) => x.k - y.k);
      for (let i = 1; i < ems.length; i++) {
        const prev = arrivalAt(lab, ems[i - 1]), cur = arrivalAt(lab, ems[i]);
        assert.ok(cur >= prev - 0.05, `${name} ${p}: pulse ${ems[i].k} (${cur.toFixed(3)}) overtook ${ems[i - 1].k} (${prev.toFixed(3)})`);
      }
    }
  }
});

/** A slow well between the source and the right edge; the relay sits beyond it, off the chord. */
const ORDER_WORLD = (path: Path): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [{ id: "w", parent: "root", origin: [48.5, 49.4], scale: 1, extent: 18.7, echoSpeed: 6, rate: 1, shearMin: 0.163, changes: [] }],
  emitters: [
    { id: "S", domain: "root", pos: [22.74, 60.89], period: 4, phase: 0, hue: 190 },
    { id: "R", domain: "root", pos: [65.15, 30.71], period: 4, phase: 0, hue: 40, relay: { from: "S", delay: 0.414 } },
  ],
  laws: { ...LAWFUL, path },
});
const orderOf = (spec: WorldSpec, t = 60) => { const l = newLab(spec); l.t = t; return court(l).findings.find((f) => f.id === "order")!; };

test("court ORDER under PATH·BENT: judged on the paths the probe really hears, and the line says so", () => {
  const chord = orderOf(ORDER_WORLD("straight")), bent = orderOf(ORDER_WORLD("bent"));
  // on chords the slow well makes one corner hear R before S; with bent paths S's pulse goes round the well and arrives first everywhere
  assert.equal(chord.verdict, "permits");
  assert.match(chord.line, /hears R before S/);
  assert.doesNotMatch(chord.line, /bent paths/);
  assert.equal(bent.verdict, "holds");
  assert.match(bent.line, /every cause first at all 36 positions · bent paths/);
});

test("court ORDER under PATH·BENT: leaves the live probe and solved fields of the caller alone, and is cached per rev", () => {
  const lab = newLab(ORDER_WORLD("bent"));
  lab.t = 60; lab.probe = [33, 71];
  const a = court(lab), rev = lab.rev;
  assert.deepEqual(lab.probe, [33, 71]);
  assert.equal(lab.fields.size, 0, "the scratch lab solved its own fields");
  assert.strictEqual(court(lab), a);
  assert.equal(lab.rev, rev);
});

test("court ORDER under PATH·BENT + ARRIVE: still judges every era, names it, stays quick", () => {
  const spec = ORDER_WORLD("bent");
  spec.arrive = { t: 30, until: 70, medium: "uniform" };
  const t0 = performance.now();
  const f = orderOf(spec, 100);
  const ms = performance.now() - t0;
  assert.ok(f.verdict === "holds" || f.verdict === "permits");
  assert.ok(ms < 6000, `took ${ms.toFixed(0)} ms`);
  // a world with no relays has nothing to solve
  const none = ORDER_WORLD("bent"); none.emitters = none.emitters.slice(0, 1);
  assert.equal(orderOf(none).line.startsWith("✓ no relays"), true);
});

test("bulk worlds stay on chords under PATH·BENT (no bent label)", () => {
  const spec = ORDER_WORLD("bent"); spec.bulk = true;
  const l = newLab(spec); l.t = 60;
  assert.equal(isBent(l), false);
  assert.doesNotMatch(court(l).findings.find((f) => f.id === "order")!.line, /bent paths/);
  assert.equal(fieldOf(l, emissionsUpTo(l, 60, 1)[0]), null);
});
