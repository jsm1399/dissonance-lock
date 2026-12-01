import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL, NOISEPOW_STEPS, auditRay, fitNoisePow, fitAbsorption, isLawful, parseLaws, retain, validateLaws } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { court } from "../src/lab/court.js";
import { cycleLaw, lawFit, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { lawsLine } from "../src/lab/lines.js";
import { FADE_NOISE, TRIALS, fadeCheck, hiddenLaws } from "../src/lab/trials.js";
import { decodeWorld, encodeWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
const trial = (id: string) => TRIALS.find((t) => t.id === id)!;
const fresh = (id: string): Lab => { const t = trial(id), l = newLab(t.world()); l.t = t.t; return l; };
const info = (l: Lab) => court(l).findings.find((f) => f.id === "info")!;
const set = (l: Lab, o: Partial<Laws>) => { l.spec.laws = { ...(l.spec.laws ?? LAWFUL), ...o }; rebuild(l); };
const clear = (l: Lab, k: "noisePow" | "lossPow") => { const x = { ...(l.spec.laws ?? LAWFUL) }; delete x[k]; l.spec.laws = x; rebuild(l); };
const well = (laws: Laws): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [{ id: "w", parent: "root", origin: [55, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: 0.3, changes: [] }],
  emitters: [{ id: "A", domain: "root", pos: [15, 50], period: 4, phase: 0, hue: 190 }], laws,
});

test("FADE: optional, validated, parsed; absent = exactly the old information law", () => {
  assert.equal(isLawful(L({ noisePow: 2 })), false);
  for (const bad of [0, -1, 5, NaN, Infinity]) assert.ok(validateLaws(L({ noisePow: bad })).length > 0, `noisePow ${bad}`);
  assert.deepEqual(validateLaws(L({ noisePow: 0.5 })), []);
  assert.equal(parseLaws({ ...LAWFUL, noisePow: 1.5 })?.noisePow, 1.5);
  assert.equal(parseLaws({ ...LAWFUL, noisePow: "x" }), null);
  for (const noise of [0, 0.02, 0.06]) for (const x of [0.5, 1, 7.3, 20]) {
    assert.equal(retain(L({ noise }), x), Math.exp(-noise * x), "regression: default fidelity is bit-identical");
  }
  const w = well(L({ noise: 0.02, noisePow: 1.5 }));
  assert.equal(decodeWorld(encodeWorld(w))?.laws?.noisePow, 1.5);
  assert.equal(decodeWorld(encodeWorld(well(L({ noise: 0.02 }))))?.laws?.noisePow, undefined);
});

test("fidelity is additive over a cut only at exponent 1; the audit books it per stretch", () => {
  const fid = (laws: Laws, parts: number[]) => auditRay(laws, parts.map((len) => ({ domain: "w", length: len })), new Set(["w"]), 100, 40).fidelity;
  assert.ok(Math.abs(fid(L({ noise: 0.03 }), [20]) - fid(L({ noise: 0.03 }), [10, 10])) < 1e-12);
  assert.ok(fid(L({ noise: 0.03, noisePow: 1.5 }), [10, 10]) > fid(L({ noise: 0.03, noisePow: 1.5 }), [20]), "q>1: the cut channel is better");
  assert.ok(fid(L({ noise: 0.03, noisePow: 0.5 }), [10, 10]) < fid(L({ noise: 0.03, noisePow: 0.5 }), [20]), "q<1: the cut channel is worse");
});

test("Court INFO: q>1 violated, q<1 permitted (boundary tax), linear holds; needs a well and noise to apply", () => {
  const lab = (laws: Laws) => { const l = newLab(well(laws)); l.t = 40; return l; };
  const v = info(lab(L({ noise: 0.02, noisePow: 1.5 })));
  assert.equal(v.verdict, "violated");
  assert.ok(v.line.includes("creates information") && v.line.includes("two 4-unit") && v.line.includes("one 8-unit"), v.line);
  assert.equal(info(lab(L({ noise: 0.02, noisePow: 0.5 }))).verdict, "permits");
  assert.equal(info(lab(L({ noise: 0.02, noisePow: 1 }))).verdict, "holds");
  assert.equal(info(lab(L({ noise: 0.02 }))).verdict, "holds");
  assert.equal(info(lab(L({ noise: 0, noisePow: 2 }))).verdict, "holds", "no noise: nothing to cut");
  const noWell = well(L({ noise: 0.02, noisePow: 2 })); noWell.domains[0].shearMin = null;
  const nw = newLab(noWell); nw.t = 40;
  assert.equal(info(nw).verdict, "holds", "no well: the law is inert");
  assert.equal(court(lab(L({ noise: 0.02, noisePow: 1.5 }))).clean, false);
});

test("FADE knob cycles LINEAR -> 0.5 -> 1.5 -> 2 -> LINEAR", () => {
  const l = newLab(well(L()));
  const seen = [0, 0, 0, 0].map(() => cycleLaw(l, "noisePow").noisePow);
  assert.deepEqual(seen, [...NOISEPOW_STEPS, undefined]);
});

test("Trial 17: every repair is judged by the Court and every shortcut is refused", () => {
  const t = trial("fidelity");
  assert.equal(TRIALS[16].id, "fidelity");
  const l0 = fresh("fidelity");
  assert.equal(t.check(l0).ok, false);
  assert.equal(info(l0).verdict, "violated");
  // the intended repair: two clicks of FADE (1.5 -> 2 -> LINEAR)
  const l = fresh("fidelity");
  cycleLaw(l, "noisePow"); assert.equal(t.check(l).ok, false, "FADE 2 is still creating information");
  cycleLaw(l, "noisePow"); assert.equal(t.check(l).ok, true, t.check(l).status);
  // sweep: noise setting x fade setting x well kept or not -> passes exactly for additive fidelity with measured noise and the well
  for (const noise of [0, 0.02, 0.06]) for (const pow of [undefined, ...NOISEPOW_STEPS]) for (const keep of [true, false]) {
    const x = fresh("fidelity");
    const laws = { ...(x.spec.laws as Laws), noise }; delete laws.noisePow; if (pow !== undefined) laws.noisePow = pow;
    x.spec.laws = laws;
    if (!keep) x.spec.domains[0].shearMin = null;
    rebuild(x);
    const want = noise >= FADE_NOISE && pow === undefined && keep;
    assert.equal(t.check(x).ok, want, `noise ${noise} pow ${pow} well ${keep}: ${t.check(x).status}`);
  }
});

test("hidden-law trial never uses FADE, ABSORB, SPREAD or LIMIT", () => {
  for (let s = 0; s < 200; s++) { const h = hiddenLaws(s); assert.equal(h.noisePow, undefined); assert.equal(h.lossPow, undefined); }
});

test("LAWS fit measures the absorption and information exponents instead of assuming 1", () => {
  const rows: [number | undefined, number][] = [[undefined, 1], [0.5, 0.5], [1.5, 1.5], [2, 2]];
  for (const [p, want] of rows) {
    const l = newLab(well(L({ loss: 0.03, ...(p === undefined ? {} : { lossPow: p }) }))); l.t = 40;
    const f = lawFit(l, "A")!;
    assert.equal(f.absorbPow, want, `ABSORB ${p}`);
    assert.ok(Math.abs((f.fit.loss as number) - 0.03) < 1e-6, `loss ${f.fit.loss} at ABSORB ${p}`);
    assert.ok(Math.abs(f.fit.n - 1) < 1e-6, "flux exponent is not biased either");
  }
  for (const [q, want] of [[undefined, 1], [0.5, 0.5], [1.5, 1.5], [2, 2]] as [number | undefined, number][]) {
    const l = newLab(well(L({ noise: 0.02, ...(q === undefined ? {} : { noisePow: q }) }))); l.t = 40;
    const f = lawFit(l, "A")!;
    assert.equal(f.noisePow, want, `FADE ${q}`);
    assert.ok(Math.abs((f.noise as number) - 0.02) < 1e-6, `noise ${f.noise}`);
  }
  const l = newLab(well(L({ loss: 0.03, lossPow: 1.5 }))); l.t = 40;
  assert.ok(lawsLine(lawFit(l, "A")!, false, false).includes("/len^1.5"));
  assert.ok(!lawsLine(lawFit(newLab(well(L({ loss: 0.03 }))), "A")!, false, false).includes("/len^"));
});

test("exponent fits: identical lengths cannot reveal an exponent (stay at 1); too few samples -> null", () => {
  const same = Array.from({ length: 8 }, (_, i) => ({ r: 4 + i, intensity: Math.exp(-0.5 * 8 ** 0.5) / (4 + i), parts: [8] }));
  assert.equal(fitAbsorption(same)?.pow, 1);
  assert.equal(fitNoisePow([{ fidelity: 0.5, parts: [3] }]), null);
  const two = fitNoisePow([{ fidelity: Math.exp(-0.02 * 4 ** 1.5), parts: [4] }, { fidelity: Math.exp(-0.02 * 9 ** 1.5), parts: [9] }]);
  assert.equal(two?.pow, 1.5);
  assert.equal(fitNoisePow(Array.from({ length: 6 }, () => ({ fidelity: 1, parts: [] }))), null);
});
