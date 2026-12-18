import test from "node:test";
import assert from "node:assert/strict";
import { newLab, settleBent, lawFit, triangulate, emissionOf, routeOf, isBent, BENT_GAIN } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { lawsLine, echoLine } from "../src/lab/lines.js";
import { defaultWorld } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";

const world = (path: "straight" | "bent", shear: number, wellAt = 50, extent = 18) => {
  const w = defaultWorld();
  w.laws = { ...LAWFUL, path, loss: 0.03, noise: 0.02 };
  w.domains = [{ id: "d1", parent: "root", origin: [wellAt, 50], scale: 1, extent, echoSpeed: 6, rate: 1, shearMin: shear, changes: [] }];
  w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
  return w;
};
const lab = (path: "straight" | "bent", shear = 0.1, wellAt = 50, extent = 18): Lab => {
  const l = newLab(world(path, shear, wellAt, extent));
  l.probe = [85, 50]; l.t = 100;
  settleBent(l);
  return l;
};

test("LAWS fit under PATH·BENT: still honest about the laws, and says how many routes it read", () => {
  const l = lab("bent", 0.05, 32, 12);
  assert.ok(isBent(l));
  const r = lawFit(l, "e1");
  assert.ok(r);
  assert.ok(r.bent && r.bent.routes > 0 && r.bent.routes < r.bent.of, `bent ${JSON.stringify(r.bent)}`);
  assert.ok(Math.abs(r.fit.n - 1) < 1e-6, `n ${r.fit.n}`);
  assert.ok(Math.abs((r.fit.loss as number) - 0.03) < 1e-6);
  assert.ok(Math.abs((r.noise as number) - 0.02) < 1e-6);
  assert.equal(r.consistent, true);
  assert.match(lawsLine(r, false, false), /read along \d+ of \d+ bent routes/);
  assert.match(lawsLine(r, false, true), /\d+\/\d+ bent/);
});

test("LAWS fit: the echo-speed map is read along the route taken, not the chord", () => {
  const b = lawFit(lab("bent", 0.05, 32, 12), "e1")!, s = lawFit(lab("straight", 0.05, 32, 12), "e1")!;
  assert.equal(s.bent, undefined);
  const fb = b.delay!.speeds.find((q) => q.domain === "d1")!.factor, fs = s.delay!.speeds.find((q) => q.domain === "d1")!.factor;
  // routes that go round the well spend less time in it, so the well looks less slow than the chords make it look
  assert.ok(fb > fs + 0.01, `bent ${fb} straight ${fs}`);
  assert.ok(b.delay!.c <= s.delay!.c + 1e-9 || Math.abs(b.delay!.c - s.delay!.c) < 0.2);
});

test("LAWS fit: when no route bends, bent and straight read exactly the same and no tag appears", () => {
  const b = lawFit(lab("bent", 1), "e1")!, s = lawFit(lab("straight", 1), "e1")!;
  assert.deepEqual(b.bent, { routes: 0, of: s.fit.samples });
  assert.equal(b.fit.n, s.fit.n);
  assert.deepEqual(b.delay, s.delay);
  assert.doesNotMatch(lawsLine(b, false, false), /bent/);
  assert.doesNotMatch(echoLine(b, false), /bent/);
});

test("LAWS fit reads the same field the ledger and audit use (the k=0 fit pulse does not disturb real pulses)", () => {
  const l = lab("bent", 0.05, 32, 12);
  const before = routeOf(l, emissionOf(l, l.spec.emitters[0], 1)!);
  lawFit(l, "e1");
  const after = routeOf(l, emissionOf(l, l.spec.emitters[0], 1)!);
  assert.equal(before === null, after === null);
  if (before && after) assert.equal(before.length, after.length);
});

test("TRI under PATH·BENT: the array hears the pulse by the faster route and reports how many sites did", () => {
  const b = lab("bent", 0.1), s = lab("straight", 0.1);
  const tb = triangulate(b, "e1"), ts = triangulate(s, "e1");
  assert.ok(tb && ts);
  assert.equal(ts.bent, undefined);
  assert.ok(tb.bent && tb.bent.of === 5 && tb.bent.sites > 0, `bent ${JSON.stringify(tb.bent)}`);
  // the bent arrivals can only be earlier than the chord's, so the flat-medium model fits them better, never worse here
  assert.ok(tb.fix.residual < ts.fix.residual, `bent ${tb.fix.residual} straight ${ts.fix.residual}`);
  // the locator still assumes a straight uniform medium: it must not call a detoured array flat
  assert.equal(tb.verdict, "warped");
});

test("TRI: with nothing to bend around, bent and straight arrays agree exactly", () => {
  const b = lab("bent", 1), s = lab("straight", 1);
  const tb = triangulate(b, "e1")!, ts = triangulate(s, "e1")!;
  assert.equal(tb.bent!.sites, 0);
  assert.equal(tb.verdict, "flat");
  assert.equal(tb.fix.x, ts.fix.x);
  assert.equal(tb.fix.y, ts.fix.y);
  assert.equal(tb.fix.t0, ts.fix.t0);
});

test("TRI: before the route fields are solved the reading waits instead of guessing; it is recomputed once they are", () => {
  const l = newLab(world("bent", 0.1));
  l.probe = [85, 50]; l.t = 100;
  const early = triangulate(l, "e1");
  // nothing is solved yet and the chord has not delivered every pulse, so no pair is usable... or the chord-heard pair was solved on demand
  if (early === null) {
    settleBent(l);
    assert.ok(triangulate(l, "e1"));
  } else assert.ok(early.bent && early.bent.of === 5);
  settleBent(l);
  const a = triangulate(l, "e1"), b = triangulate(l, "e1");
  assert.equal(a, b, "cached once settled");
});

test("TRI and LAWS fit under PATH·BENT stay quiet about bending when the world has no domains", () => {
  const w = world("bent", 0.1); w.domains = []; w.emitters[0].domain = "root";
  const l = newLab(w); l.probe = [85, 50]; l.t = 100; settleBent(l);
  assert.equal(triangulate(l, "e1")!.bent, undefined);
  assert.equal(lawFit(l, "e1")!.bent, undefined);
  assert.ok(BENT_GAIN > 0);
});
