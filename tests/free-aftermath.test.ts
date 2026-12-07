import test from "node:test";
import assert from "node:assert/strict";
import { auditEmitter, lawFit, newLab } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { createObservatory } from "../src/lab/observatory.js";
import { SPREAD_STEPS } from "../src/core/laws/index.js";
import { TRIALS, freeBrief, freeCheck, freeHidden, freeOf, freeStart, freeWorld, longOf } from "../src/lab/trials.js";
import { lawsAfter, lawsOf, parseWorld, validate } from "../src/lab/world.js";
import { auditLine } from "../src/lab/lines.js";

const FI = TRIALS.findIndex((t) => t.id === "free");
const mk = (seed: number): { lab: Lab; s: ReturnType<typeof freeOf> } => { const s = freeOf(seed); const lab = newLab(freeWorld(s)); lab.t = 30; return { lab, s }; };

const drawn: { t: string; x: number; y: number }[] = [];
function mockCtx(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = { font: "10px mono", textAlign: "left" };
  const noop = (): void => undefined;
  return new Proxy(store, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

test("free aftermath: registered as trial 26; seeds deterministic, valid, never solved at the start, three numbers vary", () => {
  assert.equal(FI, 25);
  assert.equal(TRIALS.length, 26);
  const pairs = new Set<string>(), joins = new Set<string>(), dims = new Set<number>();
  for (let seed = 0; seed < 400; seed++) {
    const s = freeOf(seed);
    assert.deepEqual(s, freeOf(seed));
    assert.ok(s.a !== s.b && s.t >= 34 && s.t <= 94 && s.t % 4 === 2);
    assert.ok(SPREAD_STEPS.includes(s.spread) && Math.abs(s.b - 1 - s.spread) <= 1.5, "a destroyed pulse must not read -100.0%");
    const w = freeWorld(s);
    assert.deepEqual(validate(w), []);
    assert.ok(parseWorld(JSON.parse(JSON.stringify(w))) !== null);
    const lab = newLab(w);
    assert.equal(lawsOf(lab.spec).spread, undefined);
    assert.equal(lawsAfter(lab.spec).spread, s.spread);
    assert.equal(lawsAfter(lab.spec).dim, s.b);
    assert.equal(freeCheck(lab, s, null).ok, false);
    assert.equal(freeCheck(lab, s, freeStart(s.a)).ok, false);
    pairs.add(`${s.b}/${s.spread}`); joins.add(s.join); dims.add(s.b);
  }
  assert.equal(joins.size, 2); assert.equal(dims.size, 4); assert.ok(pairs.size >= 18, `${pairs.size} distinct (dimension, spread) pairs`);
  for (let seed = 0; seed < 400; seed++) assert.ok(freeBrief(freeOf(seed)).length <= 108, "brief fits the 3-line panel at 390 px");
  // older families draw from their own hash streams and are untouched
  const l28 = longOf(28);
  assert.deepEqual(longOf(28), l28);
});

test("free aftermath: the check passes for exactly one guess (dim x spread x join, swept)", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { lab, s } = mk(seed);
    const pass: string[] = [];
    for (let dim = 2; dim <= 6; dim++) for (const spread of [0.5, ...SPREAD_STEPS, 6]) for (const join of ["flux", "energy"] as const) {
      if (freeCheck(lab, s, { dim, gauss: "holds", join, spread }).ok) pass.push(`${dim}/${spread}/${join}`);
    }
    const h = freeHidden(s);
    assert.deepEqual(pass, [`${h.dim}/${h.spread}/${h.join}`]);
    // the Gauss field of a guess is not part of this trial
    assert.equal(freeCheck(lab, s, { ...h, gauss: "runaway" }).ok, true);
  }
});

test("free aftermath: the instruments determine all three numbers on 400 seeds (THEN: n exactly; AUDIT: dimension from the residual, join)", () => {
  for (let seed = 0; seed < 400; seed++) {
    const { lab, s } = mk(seed);
    const lt = lawFit(lab, "E", true);
    assert.ok(lt, `seed ${seed}`);
    assert.ok(Math.abs(lt.fit.n - s.spread) < 5e-3, `seed ${seed}: THEN fits r^-${lt.fit.n} vs ${s.spread}`);
    lab.t = s.t + 40;
    const au = auditEmitter(lab, "E");
    assert.ok(au);
    const n = Number(lt.fit.n.toFixed(2)), shown = (au.audit.relResidual * 100).toFixed(1);
    const dims = au.audit.verdict === "conserved" ? [n + 1] : [2, 3, 4, 5, 6].filter((d) => ((Math.pow(au.audit.r, d - 1 - n) - 1) * 100).toFixed(1) === shown);
    assert.deepEqual(dims, [s.b], `seed ${seed}: the displayed residual ${shown}% names one dimension`);
    assert.equal(au.audit.verdict === "conserved", s.spread === s.b - 1);
    lab.t = s.t + 1;
    const aj = auditEmitter(lab, "E");
    assert.ok(aj?.audit.epoch, `seed ${seed}: the seam is crossed`);
    assert.equal(aj.audit.epoch.join, s.join);
    const line = auditLine("E", aj.audit, false);
    assert.ok(line.includes(`epoch r${aj.audit.epoch.rc.toFixed(0)} ${s.join}`), line);
    if (s.join === "flux") assert.ok(Math.abs(aj.audit.epoch.jump) > 0.05, `seed ${seed}: a flux join across b != a jumps`);
  }
});

test("free aftermath: observatory solves by clicking THEN·DIM, THEN·SPREAD and JOIN; the world and the first regime stay untouched", () => {
  for (const seed of [2, 8, 15, 23, 31, 44, 57]) {
    const o = createObservatory({ onChange() {}, onExit() {}, link: () => "", copy: async () => true, seedBase: () => seed - 1 } as never);
    o.openTrial(FI);
    const frame = (): void => { drawn.length = 0; o.draw(mockCtx(), 1000, 780, 1000, 0.01); };
    frame();
    const s = freeOf(seed), h = freeHidden(s);
    const names = drawn.map((d) => d.t);
    for (const want of ["THEN·DIM·", "THEN·SPREAD·", "JOIN·"]) assert.ok(names.some((n) => n.startsWith(want)), `${want} offered`);
    for (const banned of ["EPOCH", "FRONT", "ORIGIN", "COURT", "THEN·LOSS", "THEN·NOISE", "THEN·ABSORB", "THEN·FADE", "THEN·HOLDS", "THEN·LEAKY", "THEN·RUNAWAY"]) assert.ok(!names.some((n) => n.startsWith(banned)), `${banned} hidden`);
    assert.ok(!names.some((n) => /declared/.test(n)));
    const click = (pred: (t: string) => boolean): void => {
      const hit = drawn.find((d) => pred(d.t));
      assert.ok(hit, "button drawn");
      o.pointerDown(hit.x, hit.y); o.pointerUp(); frame();
    };
    const lab = o.lab() as Lab;
    const before = JSON.stringify(lab.spec);
    click((t) => t === "LAWFUL"); o.key("`", false); o.key("g", false); frame();
    assert.equal(JSON.stringify(lab.spec), before);
    const turn = (label: string, pred: (t: string) => boolean, max: number): void => { for (let i = 0; i < max && !drawn.some((d) => d.t === label); i++) click(pred); };
    turn(`THEN·DIM·${h.dim}`, (t) => t.startsWith("THEN·DIM·"), 6);
    turn(`JOIN·${h.join.toUpperCase()}`, (t) => t.startsWith("JOIN·"), 2);
    assert.equal(o.trialState()?.ok, s.a - 1 === s.spread, "two of three numbers are not enough, unless the start spread already is the answer");
    turn(`THEN·SPREAD·${h.spread}`, (t) => t.startsWith("THEN·SPREAD·"), SPREAD_STEPS.length + 1);
    assert.equal(JSON.stringify(lab.spec), before, "knobs turn the guess, not the world");
    assert.equal(o.trialState()?.ok, true, `seed ${seed} solved by the three knobs`);
    for (let i = 0; i < 400; i++) o.draw(mockCtx(), 1000, 780, 1000 + i * 10, 0.01);
    assert.equal(o.trialState()?.done, true);
  }
});
