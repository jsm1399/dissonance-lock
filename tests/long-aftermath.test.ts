import test from "node:test";
import assert from "node:assert/strict";
import { auditEmitter, lawFit, newLab } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { createObservatory } from "../src/lab/observatory.js";
import { POW_CHOICES, TRIALS, hushedOf, longBrief, longCheck, longHidden, longOf, longStart, longWorld } from "../src/lab/trials.js";
import { lawsAfter, lawsOf, parseWorld, validate } from "../src/lab/world.js";
import { lawsLine } from "../src/lab/lines.js";

const LI = TRIALS.findIndex((t) => t.id === "long");
const mk = (seed: number): { lab: Lab; s: ReturnType<typeof longOf> } => { const s = longOf(seed); const lab = newLab(longWorld(s)); lab.t = 30; return { lab, s }; };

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

test("long aftermath: registered as trial 25; seeds deterministic, valid, never solved at the start, seven numbers vary", () => {
  assert.equal(LI, 24);
  assert.equal(TRIALS.length, 25);
  const seen = { gauss: new Set<string>(), join: new Set<string>(), dim: new Set<number>(), loss: new Set<number>(), noise: new Set<number>(), lp: new Set<number>(), np: new Set<number>() };
  for (let seed = 0; seed < 300; seed++) {
    const s = longOf(seed);
    assert.deepEqual(s, longOf(seed));
    assert.ok(s.a !== s.b && s.t >= 34 && s.t <= 94 && s.t % 4 === 2);
    assert.ok(s.loss > 0 && s.noise > 0, "an exponent is only measurable when there is something to measure");
    const w = longWorld(s);
    assert.deepEqual(validate(w), []);
    assert.ok(parseWorld(JSON.parse(JSON.stringify(w))) !== null);
    const lab = newLab(w);
    const first = lawsOf(lab.spec), after = lawsAfter(lab.spec);
    assert.equal(first.loss, 0); assert.equal(first.noise, 0); assert.equal(first.lossPow, undefined); assert.equal(first.noisePow, undefined);
    assert.equal(after.loss, s.loss); assert.equal(after.noise, s.noise);
    assert.equal(after.lossPow ?? 1, s.lossPow); assert.equal(after.noisePow ?? 1, s.noisePow);
    assert.equal(longCheck(lab, s, null).ok, false);
    assert.equal(longCheck(lab, s, longStart(s.a)).ok, false);
    seen.gauss.add(s.gauss); seen.join.add(s.join); seen.dim.add(s.b); seen.loss.add(s.loss); seen.noise.add(s.noise); seen.lp.add(s.lossPow); seen.np.add(s.noisePow);
  }
  assert.equal(seen.gauss.size, 3); assert.equal(seen.join.size, 2); assert.equal(seen.dim.size, 4); assert.equal(seen.loss.size, 3); assert.equal(seen.noise.size, 2);
  assert.equal(seen.lp.size, 4); assert.equal(seen.np.size, 4);
  for (let seed = 0; seed < 300; seed++) assert.ok(longBrief(longOf(seed)).length <= 108, "brief fits the 3-line panel at 390 px");
  // the older trials draw from their own hash streams: their seeds are unchanged
  assert.deepEqual(hushedOf(27), hushedOf(27));
  const h27 = hushedOf(27); // pinned by ?seed=3 in the browser checks of v1.50: D3·holds·loss 0.1·noise 0.06·energy join
  assert.deepEqual([h27.b, h27.gauss, h27.loss, h27.noise, h27.join], [3, "holds", 0.1, 0.06, "energy"]);
  for (let seed = 0; seed < 300; seed++) { const q = longOf(seed); assert.ok(!(q.loss === 0.1 && q.lossPow === 2), "the swallowing pair is never drawn"); }
});

test("long aftermath: the check passes for exactly one guess (dim x gauss x join x loss x noise x p x q, swept)", () => {
  for (let seed = 1; seed <= 4; seed++) {
    const { lab, s } = mk(seed);
    const pass: string[] = [];
    for (let dim = 2; dim <= 6; dim++) for (const gauss of ["holds", "leaky", "runaway"] as const) for (const join of ["flux", "energy"] as const)
      for (const loss of [0, 0.01, 0.03, 0.1]) for (const noise of [0, 0.02, 0.06]) for (const lossPow of POW_CHOICES) for (const noisePow of POW_CHOICES) {
        if (longCheck(lab, s, { dim, gauss, join, loss, noise, lossPow, noisePow }).ok) pass.push(`${dim}${gauss}${join}${loss}${noise}${lossPow}${noisePow}`);
      }
    const h = longHidden(s);
    assert.deepEqual(pass, [`${h.dim}${h.gauss}${h.join}${h.loss}${h.noise}${h.lossPow}${h.noisePow}`]);
    // a guess missing the new fields reads them as additive (1), never as the answer unless the truth is additive
    const base = { dim: h.dim, gauss: h.gauss, join: h.join, loss: h.loss, noise: h.noise };
    assert.equal(longCheck(lab, s, base).ok, h.lossPow === 1 && h.noisePow === 1);
  }
});

test("long aftermath: the instruments determine all seven numbers on 120 seeds (THEN: n, loss^p, noise^q; AUDIT: law, join)", () => {
  for (let seed = 1; seed <= 120; seed++) {
    const { lab, s } = mk(seed);
    const lt = lawFit(lab, "E", true);
    assert.ok(lt && lt.fit.loss !== null && lt.noise !== null, `seed ${seed}: both are measurable`);
    assert.ok(Math.abs(lt.fit.loss - s.loss) < 2e-3, `seed ${seed}: THEN absorbs ${lt.fit.loss} vs ${s.loss}`);
    assert.equal(lt.absorbPow, s.lossPow, `seed ${seed}: absorption exponent`);
    assert.ok(Math.abs(lt.noise - s.noise) < 2e-3, `seed ${seed}: THEN fades ${lt.noise} vs ${s.noise}`);
    assert.equal(lt.noisePow, s.noisePow, `seed ${seed}: fade exponent`);
    assert.ok(lt.guesses.some((g) => g.dim === s.b && g.gauss === s.gauss));
    const l0 = lawFit(lab, "E");
    assert.ok(l0 && l0.absorbPow === null || l0?.absorbPow === 1, "the first regime is additive and quiet");
    assert.ok(l0 && l0.noise !== null && Math.abs(l0.noise) < 2e-3);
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

test("long aftermath: the THEN line shows both exponents when they are not additive", () => {
  let shown = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { lab, s } = mk(seed);
    const lt = lawFit(lab, "E", true) as NonNullable<ReturnType<typeof lawFit>>;
    const wide = lawsLine(lt, true, false, true), narrow = lawsLine(lt, true, true, true);
    assert.equal(/\/len\^/.test(wide), s.lossPow !== 1, `seed ${seed}`);
    assert.equal(/fades \d\.\d{3}\^/.test(wide), s.noisePow !== 1, `seed ${seed}`);
    assert.equal(/abs \d\.\d{3}\^/.test(narrow), s.lossPow !== 1);
    assert.equal(/fade \d\.\d{3}\^/.test(narrow), s.noisePow !== 1);
    if (s.lossPow !== 1 && s.noisePow !== 1) shown++;
  }
  assert.ok(shown > 0);
});

test("long aftermath: observatory solves by clicking seven THEN knobs; the world and the first regime stay untouched", () => {
  for (const seed of [2, 8, 15, 23, 31, 44]) {
    const o = createObservatory({ onChange() {}, onExit() {}, link: () => "", copy: async () => true, seedBase: () => seed - 1 } as never);
    o.openTrial(LI);
    const frame = (): void => { drawn.length = 0; o.draw(mockCtx(), 1000, 780, 1000, 0.01); };
    frame();
    const s = longOf(seed), h = longHidden(s);
    const names = drawn.map((d) => d.t);
    for (const want of ["THEN·DIM·", "THEN·LOSS·", "THEN·NOISE·", "THEN·ABSORB·", "THEN·FADE·", "JOIN·"]) assert.ok(names.some((n) => n.startsWith(want)), `${want} offered`);
    for (const banned of ["EPOCH", "FRONT", "ORIGIN", "COURT"]) assert.ok(!names.some((n) => n.startsWith(banned)), `${banned} hidden`);
    assert.ok(!names.some((n) => /declared/.test(n)));
    const click = (pred: (t: string) => boolean): void => {
      const hit = drawn.find((d) => pred(d.t));
      assert.ok(hit, "button drawn");
      o.pointerDown(hit.x, hit.y); o.pointerUp(); frame();
    };
    const lab = o.lab() as Lab;
    const before = JSON.stringify(lab.spec);
    click((t) => t.startsWith("THEN·ABSORB·")); click((t) => t.startsWith("THEN·FADE·")); click((t) => t === "LAWFUL"); o.key("`", false); frame();
    assert.equal(JSON.stringify(lab.spec), before);
    const isGauss = (t: string): boolean => /^THEN·(HOLDS|LEAKY|RUNAWAY)$/.test(t);
    const turn = (label: string, pred: (t: string) => boolean, max: number): void => { for (let i = 0; i < max && !drawn.some((d) => d.t === label); i++) click(pred); };
    turn(`THEN·DIM·${h.dim}`, (t) => t.startsWith("THEN·DIM·"), 6);
    turn(`THEN·${h.gauss.toUpperCase()}`, isGauss, 3);
    turn(`JOIN·${h.join.toUpperCase()}`, (t) => t.startsWith("JOIN·"), 2);
    turn(`THEN·LOSS·${h.loss}`, (t) => t.startsWith("THEN·LOSS·"), 4);
    turn(`THEN·NOISE·${h.noise}`, (t) => t.startsWith("THEN·NOISE·"), 3);
    turn(`THEN·ABSORB·${h.lossPow}`, (t) => t.startsWith("THEN·ABSORB·"), 4);
    assert.equal(o.trialState()?.ok, drawn.some((d) => d.t === `THEN·FADE·${h.noisePow}`), "the fade exponent is the seventh number: solved only once it matches");
    turn(`THEN·FADE·${h.noisePow}`, (t) => t.startsWith("THEN·FADE·"), 4);
    assert.equal(JSON.stringify(lab.spec), before, "knobs turn the guess, not the world");
    assert.equal(o.trialState()?.ok, true, `seed ${seed} solved by the seven knobs`);
    for (let i = 0; i < 400; i++) o.draw(mockCtx(), 1000, 780, 1000 + i * 10, 0.01);
    assert.equal(o.trialState()?.done, true);
  }
});
