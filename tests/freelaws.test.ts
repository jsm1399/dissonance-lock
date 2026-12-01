import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL, SPREAD_STEPS, auditRay, balancingDims, isLawful, parseLaws, spreadExponent, validateLaws } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { court } from "../src/lab/court.js";
import { cycleLaw, lawFit, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { TRIALS, MEASURED_N, NEAREST_N, hiddenLaws } from "../src/lab/trials.js";
import { decodeWorld, encodeWorld, parseWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
type Em = WorldSpec["emitters"][number];
const em = (o: Partial<Em> & Pick<Em, "id" | "pos">): Em => ({ domain: "root", period: 4, phase: 0, hue: 190, ...o });
const one = (laws?: Laws): WorldSpec => ({ v: 1, rootSpeed: 6, domains: [], emitters: [em({ id: "E", pos: [30, 50] })], ...(laws ? { laws } : {}) });
const energy = (l: Lab) => court(l).findings.find((f) => f.id === "energy")!;
const trial = (id: string) => TRIALS.find((t) => t.id === id)!;
const fresh = (id: string): Lab => { const t = trial(id), l = newLab(t.world()); l.t = t.t; return l; };
const set = (l: Lab, laws: Partial<Laws>, drop?: "spread") => {
  l.spec.laws = L({ ...(l.spec.laws ?? {}), ...laws });
  if (drop) delete l.spec.laws.spread;
  rebuild(l);
};

test("spread law: absent by default, validated, parsed, and it overrides the derived exponent", () => {
  assert.equal(LAWFUL.spread, undefined);
  assert.equal(isLawful(L({ spread: 1 })), false);
  assert.equal(isLawful(L()), true);
  for (const bad of [-0.1, 9, NaN, Infinity]) assert.ok(validateLaws(L({ spread: bad })).length > 0, String(bad));
  assert.deepEqual(validateLaws(L({ spread: 0 })), []);
  assert.deepEqual(parseLaws({ ...LAWFUL, spread: 2.5 })?.spread, 2.5);
  assert.equal(parseLaws({ ...LAWFUL, spread: "x" }), null);
  assert.equal("spread" in (parseLaws({ ...LAWFUL }) as object), false, "old links carry no spread");
  assert.equal(spreadExponent(L({ dim: 4, gauss: "leaky", spread: 1.5 })), 1.5);
  assert.equal(spreadExponent(L({ dim: 4, gauss: "leaky" })), 4);
});

test("balancingDims: only dim - 1 = n balances; a fractional exponent balances nothing", () => {
  assert.deepEqual(balancingDims(2), [3]);
  assert.deepEqual(balancingDims(1), [2]);
  assert.deepEqual(balancingDims(5), [6]);
  assert.deepEqual(balancingDims(2.5), []);
  assert.deepEqual(balancingDims(0.5), []);
  assert.deepEqual(balancingDims(7), []);
});

test("audit sweep: for every dimension and every SPREAD step the energy account balances iff spread = dim - 1", () => {
  for (let D = 2; D <= 6; D++) for (const s of SPREAD_STEPS) {
    const a = auditRay(L({ dim: D, spread: s }), [], new Set(), 100, 30);
    const want = s === D - 1 ? "conserved" : s < D - 1 ? "created" : "destroyed";
    assert.equal(a.verdict, want, `D${D} r^-${s}`);
  }
});

test("court ENERGY: a free exponent is judged by Gauss and the line names the fix (or says none exists)", () => {
  const ok = newLab(one(L({ dim: 3, spread: 2 })));
  assert.equal(energy(ok).verdict, "holds");
  assert.match(energy(ok).line, /r\^-2/);
  const off = newLab(one(L({ dim: 3, spread: 3 })));
  assert.equal(energy(off).verdict, "violated");
  assert.match(energy(off).line, /D3·r\^-3.*DESTROYS.*D4 balances r\^-3/);
  const low = newLab(one(L({ dim: 4, spread: 1 })));
  assert.match(energy(low).line, /CREATES.*D2 balances/);
  const frac = newLab(one(L({ dim: 3, spread: 2.5 })));
  assert.match(energy(frac).line, /no whole dimension balances r\^-2\.5/);
  // derived laws keep the old wording
  assert.match(energy(newLab(one(L({ dim: 3, gauss: "leaky" })))).line, /D3·leaky/);
});

test("court sweep: with no loops, ENERGY holds exactly when spread = dim - 1, in all 5 x 9 combinations plus AUTO", () => {
  for (let D = 2; D <= 6; D++) {
    for (const s of [undefined, ...SPREAD_STEPS]) {
      const laws = L({ dim: D, ...(s === undefined ? {} : { spread: s }) });
      const l = newLab(one(laws)); l.t = 40;
      const verdict = energy(l).verdict;
      assert.equal(verdict === "holds", s === undefined || s === D - 1, `D${D} spread ${s}`);
    }
  }
});

test("SPREAD knob: AUTO -> each step -> AUTO, and AUTO leaves the world exactly lawful again", () => {
  const l = newLab(one());
  const seen: (number | undefined)[] = [];
  for (let i = 0; i < SPREAD_STEPS.length + 1; i++) seen.push(cycleLaw(l, "spread").spread);
  assert.deepEqual(seen, [...SPREAD_STEPS, undefined]);
  assert.deepEqual(l.spec.laws, LAWFUL);
  assert.equal("spread" in (l.spec.laws as object), false);
  // a measured value between the steps joins the cycle at the start
  l.spec.laws = L({ spread: 2.4 });
  assert.equal(cycleLaw(l, "spread").spread, SPREAD_STEPS[0]);
});

test("links: a free exponent survives encode/decode; a lawful world still carries no laws; a bad one is refused", () => {
  const w = one(L({ dim: 3, spread: 2.5 }));
  assert.equal(decodeWorld(encodeWorld(w))?.laws?.spread, 2.5);
  assert.equal(decodeWorld(encodeWorld(one()))?.laws, undefined);
  const bad = JSON.parse(JSON.stringify(w)); bad.laws.spread = 99;
  assert.equal(parseWorld(bad), null);
});

test("LAWS instrument reads a free exponent honestly, including one no integer pair explains", () => {
  const l = newLab(one(L({ dim: 3, spread: 2.5 }))); l.t = 40;
  const f = lawFit(l, "E");
  assert.ok(f);
  assert.ok(Math.abs((f?.fit.n ?? 0) - 2.5) < 0.05, `fit ${f?.fit.n}`);
  assert.deepEqual(f?.guesses, []);
  assert.equal(f?.consistent, true, "declared r^-2.5 matches the measurement");
  assert.equal(f?.declared.gauss, "r^-2.5");
  const m = newLab(one(L({ dim: 4, spread: 3 }))); m.t = 40;
  const g = lawFit(m, "E");
  assert.ok(g?.guesses.some((q) => q.dim === 4 && q.gauss === "holds"));
});

test("hidden-law trials never use a free exponent (the Which-Universe guess has no SPREAD knob)", () => {
  for (let seed = 1; seed <= 60; seed++) assert.equal(hiddenLaws(seed).spread, undefined);
});

test("Trial 13 Measured Flux: DIM 2 cannot carry r^-3; only DIM 4 passes; changing the measurement is refused", () => {
  const t = trial("measured");
  assert.equal(TRIALS.indexOf(t), 12);
  const l = fresh("measured");
  assert.equal(t.check(l).ok, false);
  assert.match(t.check(l).status, /ENERGY broken/);
  assert.match(energy(l).line, /D4 balances r\^-3/);
  for (const D of [2, 3, 5, 6]) { const x = fresh("measured"); set(x, { dim: D }); assert.equal(t.check(x).ok, false, `D${D}`); }
  const solved = fresh("measured"); set(solved, { dim: 4 });
  assert.equal(t.check(solved).ok, true, t.check(solved).status);
  assert.match(t.check(solved).status, /consistent universe D4·r\^-3/);
  // the shortcut: re-declare the flux as r^-1 for D2, or go AUTO — both change the measurement
  const cheat = fresh("measured"); set(cheat, { dim: 2, spread: 1 });
  assert.equal(t.check(cheat).ok, false);
  assert.match(t.check(cheat).status, /measured flux law was changed/);
  const auto = fresh("measured"); set(auto, { dim: 2 }, "spread");
  assert.equal(t.check(auto).ok, false);
  // reachable with the player's own knob: DIM 2 -> 3 -> 4
  const knob = fresh("measured"); cycleLaw(knob, "dim"); cycleLaw(knob, "dim");
  assert.equal(t.check(knob).ok, true);
  assert.ok(parseWorld(t.world()));
  assert.equal(MEASURED_N, 3);
});

test("Trial 14 Nearest Universe: no whole dimension balances r^-2.4; the only passing universe is D3 with r^-2", () => {
  const t = trial("nearest");
  assert.equal(TRIALS.indexOf(t), 13);
  const l = fresh("nearest");
  assert.equal(t.check(l).ok, false);
  assert.match(energy(l).line, /no whole dimension balances r\^-2\.4/);
  // single changes do not suffice
  const onlyDim = fresh("nearest"); set(onlyDim, { dim: 3 });
  assert.equal(t.check(onlyDim).ok, false, "r^-2.4 is still fractional");
  const onlySpread = fresh("nearest"); set(onlySpread, { spread: 2 });
  assert.equal(t.check(onlySpread).ok, false, "D4 does not balance r^-2");
  // every (dim, exponent) pair on the grid: passes exactly D3 with 2 (explicit or AUTO·holds)
  const passing: string[] = [];
  for (let D = 2; D <= 6; D++) for (const s of [undefined, ...SPREAD_STEPS]) {
    const x = fresh("nearest"); set(x, { dim: D }, "spread"); if (s !== undefined) x.spec.laws = L({ dim: D, spread: s });
    if (t.check(x).ok) passing.push(`D${D}·${s ?? "auto"}`);
  }
  assert.deepEqual(passing, ["D3·auto", "D3·2"]);
  // too far from the measurement is refused even though the court is clean
  const far = fresh("nearest"); set(far, { dim: 4 }, "spread");
  assert.equal(t.check(far).ok, false);
  assert.match(t.check(far).status, /from the measurement r\^-2\.4/);
  // reachable with the knobs: SPREAD cycles from 2.4 to 0.5,1,1.5,2; then DIM 4 -> 5 -> 6 -> 2 -> 3
  const knob = fresh("nearest");
  for (let i = 0; i < 4; i++) cycleLaw(knob, "spread");
  assert.equal(knob.spec.laws?.spread, 2);
  for (let i = 0; i < 4; i++) cycleLaw(knob, "dim");
  assert.equal(t.check(knob).ok, true, t.check(knob).status);
  assert.equal(NEAREST_N, 2.4);
});
