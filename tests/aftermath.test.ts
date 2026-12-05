import test from "node:test";
import assert from "node:assert/strict";
import { auditEmitter, lawFit, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, aftermathCheck, aftermathHidden, aftermathOf, aftermathStart, aftermathWorld } from "../src/lab/trials.js";
import { lawsAfter, lawsOf, parseWorld, validate } from "../src/lab/world.js";
import { lawsLine } from "../src/lab/lines.js";

const AI = TRIALS.findIndex((t) => t.id === "aftermath");
const mk = (seed: number): { lab: Lab; s: ReturnType<typeof aftermathOf> } => { const s = aftermathOf(seed); const lab = newLab(aftermathWorld(s)); lab.t = 30; return { lab, s }; };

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

test("aftermath: trial is registered as number 22 and seeds are deterministic, valid and never solved at the start", () => {
  assert.equal(TRIALS.length, 22);
  assert.equal(AI, 21);
  const seen = { gauss: new Set<string>(), join: new Set<string>(), dim: new Set<number>() };
  for (let seed = 0; seed < 300; seed++) {
    const s = aftermathOf(seed);
    assert.deepEqual(s, aftermathOf(seed));
    assert.ok(s.a !== s.b && s.a >= 2 && s.a <= 4 && s.b >= 2 && s.b <= 5);
    assert.ok(s.t >= 34 && s.t <= 94 && s.t % 4 === 2);
    const w = aftermathWorld(s);
    assert.deepEqual(validate(w), []);
    assert.ok(parseWorld(JSON.parse(JSON.stringify(w))) !== null);
    const lab = newLab(w);
    assert.equal(aftermathCheck(lab, s, null).ok, false, "unsolved with the default guess");
    assert.equal(aftermathCheck(lab, s, aftermathStart(s.a)).ok, false);
    seen.gauss.add(s.gauss); seen.join.add(s.join); seen.dim.add(s.b);
  }
  assert.equal(seen.gauss.size, 3); assert.equal(seen.join.size, 2); assert.equal(seen.dim.size, 4);
});

test("aftermath: the check passes for exactly one guess (swept over every combination)", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { lab, s } = mk(seed);
    const pass: string[] = [];
    for (let dim = 2; dim <= 6; dim++) for (const gauss of ["holds", "leaky", "runaway"] as const) for (const join of ["flux", "energy"] as const) {
      if (aftermathCheck(lab, s, { dim, gauss, join }).ok) pass.push(`${dim}${gauss}${join}`);
    }
    const h = aftermathHidden(s);
    assert.deepEqual(pass, [`${h.dim}${h.gauss}${h.join}`]);
  }
});

test("aftermath: the instruments really determine the answer (THEN fit + AUDIT verdict + AUDIT join), for every seed", () => {
  for (let seed = 1; seed <= 120; seed++) {
    const { lab, s } = mk(seed);
    // 1. the fit of the NEW regime lists the true pair among its guesses; the old regime lists the old one
    const lt = lawFit(lab, "E", true);
    assert.ok(lt, "THEN fit exists");
    assert.ok(lt.guesses.some((g) => g.dim === s.b && g.gauss === s.gauss), `seed ${seed}: THEN fit names D${s.b}·${s.gauss}`);
    const l0 = lawFit(lab, "E");
    assert.ok(l0 && l0.guesses.some((g) => g.dim === s.a && g.gauss === "holds"));
    // 2. a pulse launched well after t: the verdict names the Gauss law
    lab.t = s.t + 20;
    const au = auditEmitter(lab, "E");
    assert.ok(au);
    assert.equal(au.audit.verdict, s.gauss === "holds" ? "conserved" : s.gauss === "leaky" ? "destroyed" : "created", `seed ${seed}`);
    assert.equal(au.audit.epoch, undefined, "a pulse launched after the change crosses no seam");
    // 3. a pulse launched 2 s before t and still expanding at t+1: the join shows in the epoch note
    lab.t = s.t + 1;
    const aj = auditEmitter(lab, "E");
    assert.ok(aj?.audit.epoch, `seed ${seed}: the seam is crossed`);
    assert.equal(aj.audit.epoch.join, s.join);
    if (s.join === "flux") assert.ok(Math.abs(aj.audit.epoch.jump) > 1e-6, `seed ${seed}: a flux join across D${s.a}→D${s.b} jumps`);
    else assert.ok(Math.abs(aj.audit.epoch.jump) < 1e-9);
    // 4. gauss + n fix the dimension: the deduced pair is unique among the fit's guesses
    const deduced = lt.guesses.filter((g) => g.gauss === s.gauss);
    assert.equal(deduced.length, 1);
    assert.equal(deduced[0].dim, s.b);
  }
});

test("aftermath: the THEN fit is a separate cache slot and follows the epoch; no epoch -> no THEN fit", () => {
  const { lab, s } = mk(5);
  const a = lawFit(lab, "E", true), b = lawFit(lab, "E");
  assert.ok(a && b && a !== b);
  assert.equal(lawFit(lab, "E", true), a, "cached");
  assert.equal(lawFit(lab, "E"), b, "other slot untouched");
  assert.equal(lawsAfter(lab.spec).dim, s.b);
  assert.equal(lawsOf(lab.spec).dim, s.a);
  delete lab.spec.epoch; rebuild(lab);
  assert.equal(lawFit(lab, "E", true), null);
  assert.ok(lawFit(lab, "E"));
});

test("aftermath: the hidden THEN line never prints the declared regime", () => {
  const { lab } = mk(9);
  const lt = lawFit(lab, "E", true)!;
  assert.ok(!/declared/.test(lawsLine(lt, true, false)));
  assert.ok(/declared/.test(lawsLine(lt, false, false)));
});

test("aftermath: observatory solves by clicking the three THEN knobs; every other knob and shortcut is refused", () => {
  for (const seed of [2, 8, 15, 23]) {
    const o = createObservatory({ onChange() {}, onExit() {}, link: () => "", copy: async () => true, seedBase: () => seed - 1 } as never);
    o.openTrial(AI);
    const frame = (): void => { drawn.length = 0; o.draw(mockCtx(), 1000, 780, 1000, 0.01); };
    frame();
    const s = aftermathOf(seed), h = aftermathHidden(s);
    const names = drawn.map((d) => d.t);
    for (const want of ["THEN·DIM·", "THEN·", "JOIN·"]) assert.ok(names.some((n) => n.startsWith(want)), `${want} offered`);
    for (const banned of ["EPOCH", "FRONT", "ORIGIN", "COURT"]) assert.ok(!names.some((n) => n.startsWith(banned)), `${banned} hidden`);
    assert.ok(names.includes("THEN"), "the THEN instrument row is drawn");
    assert.ok(!names.some((n) => /declared/.test(n)), "no declared regime leaks");
    const click = (pred: (t: string) => boolean): void => {
      const hit = drawn.find((d) => pred(d.t));
      assert.ok(hit, "button drawn");
      o.pointerDown(hit.x, hit.y); o.pointerUp(); frame();
    };
    const lab = o.lab() as Lab;
    const before = JSON.stringify(lab.spec);
    // refused: base law knob, LAWFUL, backtick, T hotkey
    click((t) => t.startsWith("TIME·")); click((t) => t === "LAWFUL"); o.key("`", false); o.key("t", false); frame();
    assert.equal(JSON.stringify(lab.spec), before, "the world is untouched by knobs and shortcuts");
    assert.equal(o.trialState()?.ok, false);
    // turn each THEN knob until it shows the truth
    const isGauss = (t: string): boolean => /^THEN·(HOLDS|LEAKY|RUNAWAY)$/.test(t);
    for (let i = 0; i < 6 && !drawn.some((d) => d.t === `THEN·DIM·${h.dim}`); i++) click((t) => t.startsWith("THEN·DIM·"));
    assert.equal(o.trialState()?.ok, false, "dimension alone is not the answer");
    for (let i = 0; i < 3 && !drawn.some((d) => d.t === `THEN·${h.gauss.toUpperCase()}`); i++) click(isGauss);
    for (let i = 0; i < 2 && !drawn.some((d) => d.t === `JOIN·${h.join.toUpperCase()}`); i++) click((t) => t.startsWith("JOIN·"));
    assert.equal(JSON.stringify(lab.spec), before, "knobs turn the guess, not the world");
    assert.equal(o.trialState()?.ok, true, `seed ${seed} solved by the three knobs`);
    for (let i = 0; i < 400; i++) o.draw(mockCtx(), 1000, 780, 1000 + i * 10, 0.01);
    assert.equal(o.trialState()?.done, true, "held long enough: trial cleared");
  }
});
