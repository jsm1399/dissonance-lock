import test from "node:test";
import assert from "node:assert/strict";
import { auditEmitter, lawFit, newLab } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, hushedBrief, hushedCheck, hushedHidden, hushedOf, hushedStart, hushedWorld } from "../src/lab/trials.js";
import { lawsAfter, lawsOf, parseWorld, validate } from "../src/lab/world.js";
import { lawsLine } from "../src/lab/lines.js";

const HI = TRIALS.findIndex((t) => t.id === "hushed");
const mk = (seed: number): { lab: Lab; s: ReturnType<typeof hushedOf> } => { const s = hushedOf(seed); const lab = newLab(hushedWorld(s)); lab.t = 30; return { lab, s }; };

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

test("hushed aftermath: registered as trial 24; seeds deterministic, valid, never solved at the start, five numbers vary", () => {
  assert.equal(TRIALS.length, 25);
  assert.equal(HI, 23);
  const seen = { gauss: new Set<string>(), join: new Set<string>(), dim: new Set<number>(), loss: new Set<number>(), noise: new Set<number>() };
  for (let seed = 0; seed < 300; seed++) {
    const s = hushedOf(seed);
    assert.deepEqual(s, hushedOf(seed));
    assert.ok(s.a !== s.b && s.t >= 34 && s.t <= 94 && s.t % 4 === 2);
    const w = hushedWorld(s);
    assert.deepEqual(validate(w), []);
    assert.ok(parseWorld(JSON.parse(JSON.stringify(w))) !== null);
    const lab = newLab(w);
    assert.equal(lawsOf(lab.spec).loss, 0);
    assert.equal(lawsOf(lab.spec).noise, 0, "the first regime is quiet");
    assert.equal(lawsAfter(lab.spec).loss, s.loss);
    assert.equal(lawsAfter(lab.spec).noise, s.noise);
    assert.equal(hushedCheck(lab, s, null).ok, false);
    assert.equal(hushedCheck(lab, s, hushedStart(s.a)).ok, false);
    seen.gauss.add(s.gauss); seen.join.add(s.join); seen.dim.add(s.b); seen.loss.add(s.loss); seen.noise.add(s.noise);
  }
  assert.equal(seen.gauss.size, 3); assert.equal(seen.join.size, 2); assert.equal(seen.dim.size, 4); assert.equal(seen.loss.size, 4); assert.equal(seen.noise.size, 3);
  assert.ok(hushedBrief(hushedOf(1)).length <= 175, "brief fits a phone");
});

test("hushed aftermath: the check passes for exactly one guess (dim x gauss x join x loss x noise, swept)", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { lab, s } = mk(seed);
    const pass: string[] = [];
    for (let dim = 2; dim <= 6; dim++) for (const gauss of ["holds", "leaky", "runaway"] as const) for (const join of ["flux", "energy"] as const)
      for (const loss of [0, 0.01, 0.03, 0.1]) for (const noise of [0, 0.02, 0.06]) {
        if (hushedCheck(lab, s, { dim, gauss, join, loss, noise }).ok) pass.push(`${dim}${gauss}${join}${loss}${noise}`);
      }
    const h = hushedHidden(s);
    assert.deepEqual(pass, [`${h.dim}${h.gauss}${h.join}${h.loss}${h.noise}`]);
  }
});

test("hushed aftermath: the instruments determine all five numbers on 120 seeds (THEN: n, absorption, fade; AUDIT: law, join)", () => {
  for (let seed = 1; seed <= 120; seed++) {
    const { lab, s } = mk(seed);
    const lt = lawFit(lab, "E", true);
    assert.ok(lt && lt.fit.loss !== null, `seed ${seed}: absorption is measurable`);
    assert.ok(Math.abs(lt.fit.loss - s.loss) < 2e-3, `seed ${seed}: THEN absorbs ${lt.fit.loss} vs ${s.loss}`);
    assert.ok(lt.noise !== null, `seed ${seed}: the well is crossed`);
    assert.ok(Math.abs(lt.noise - s.noise) < 2e-3, `seed ${seed}: THEN fades ${lt.noise} vs ${s.noise}`);
    assert.equal(lt.noisePow, 1);
    assert.ok(lt.guesses.some((g) => g.dim === s.b && g.gauss === s.gauss));
    const l0 = lawFit(lab, "E");
    assert.ok(l0 && l0.noise !== null && Math.abs(l0.noise) < 2e-3, "the first regime is quiet");
    lab.t = s.t + 20;
    const au = auditEmitter(lab, "E");
    assert.ok(au);
    assert.equal(au.audit.verdict, s.gauss === "holds" ? "conserved" : s.gauss === "leaky" ? "destroyed" : "created", `seed ${seed}`);
    lab.t = s.t + 1;
    const aj = auditEmitter(lab, "E");
    assert.ok(aj?.audit.epoch, `seed ${seed}: the seam is crossed`);
    assert.equal(aj.audit.epoch.join, s.join);
  }
});

test("hushed aftermath: THEN line reports the fade; the ordinary LAWS line does not", () => {
  const { lab, s } = mk(5);
  const lt = lawFit(lab, "E", true);
  assert.ok(lt);
  assert.match(lawsLine(lt, true, false, true), /fades \d\.\d{3}\/len/);
  assert.match(lawsLine(lt, true, true, true), /fade \d\.\d{3}/);
  assert.doesNotMatch(lawsLine(lt, true, false), /fades/);
  assert.equal(s.a !== s.b, true);
});

test("hushed aftermath: observatory solves by clicking five THEN knobs; the world and the first regime stay untouched", () => {
  for (const seed of [2, 8, 15, 23, 31]) {
    const o = createObservatory({ onChange() {}, onExit() {}, link: () => "", copy: async () => true, seedBase: () => seed - 1 } as never);
    o.openTrial(HI);
    const frame = (): void => { drawn.length = 0; o.draw(mockCtx(), 1000, 780, 1000, 0.01); };
    frame();
    const s = hushedOf(seed), h = hushedHidden(s);
    const names = drawn.map((d) => d.t);
    for (const want of ["THEN·DIM·", "THEN·LOSS·", "THEN·NOISE·", "JOIN·"]) assert.ok(names.some((n) => n.startsWith(want)), `${want} offered`);
    for (const banned of ["EPOCH", "FRONT", "ORIGIN", "COURT"]) assert.ok(!names.some((n) => n.startsWith(banned)), `${banned} hidden`);
    assert.ok(!names.some((n) => /declared/.test(n)));
    const click = (pred: (t: string) => boolean): void => {
      const hit = drawn.find((d) => pred(d.t));
      assert.ok(hit, "button drawn");
      o.pointerDown(hit.x, hit.y); o.pointerUp(); frame();
    };
    const lab = o.lab() as Lab;
    const before = JSON.stringify(lab.spec);
    click((t) => t.startsWith("NOISE·")); click((t) => t === "LAWFUL"); o.key("`", false); frame();
    assert.equal(JSON.stringify(lab.spec), before);
    const isGauss = (t: string): boolean => /^THEN·(HOLDS|LEAKY|RUNAWAY)$/.test(t);
    for (let i = 0; i < 6 && !drawn.some((d) => d.t === `THEN·DIM·${h.dim}`); i++) click((t) => t.startsWith("THEN·DIM·"));
    for (let i = 0; i < 3 && !drawn.some((d) => d.t === `THEN·${h.gauss.toUpperCase()}`); i++) click(isGauss);
    for (let i = 0; i < 2 && !drawn.some((d) => d.t === `JOIN·${h.join.toUpperCase()}`); i++) click((t) => t.startsWith("JOIN·"));
    for (let i = 0; i < 4 && !drawn.some((d) => d.t === `THEN·LOSS·${h.loss}`); i++) click((t) => t.startsWith("THEN·LOSS·"));
    assert.equal(o.trialState()?.ok, h.noise === 0, "noise is the fifth number: solved only if it is already 0");
    for (let i = 0; i < 3 && !drawn.some((d) => d.t === `THEN·NOISE·${h.noise}`); i++) click((t) => t.startsWith("THEN·NOISE·"));
    assert.equal(JSON.stringify(lab.spec), before, "knobs turn the guess, not the world");
    assert.equal(o.trialState()?.ok, true, `seed ${seed} solved by the five knobs`);
    for (let i = 0; i < 400; i++) o.draw(mockCtx(), 1000, 780, 1000 + i * 10, 0.01);
    assert.equal(o.trialState()?.done, true);
  }
});
