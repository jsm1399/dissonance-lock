import test from "node:test";
import assert from "node:assert/strict";
import { EPOCH_KNOBS, cycleEpoch, newLab, setEpoch } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { createObservatory } from "../src/lab/observatory.js";
import { decodeWorld, defaultWorld, encodeWorld, lawsAfter, lawsOf, parseWorld, validate } from "../src/lab/world.js";

/** default world (shear well d2, emitters, drifting clocks) with an epoch D2 -> D3, joined energy-continuously so only the knobs under test can fail */
function epochLab(t = 60): Lab {
  const lab = newLab(defaultWorld());
  lab.t = t;
  setEpoch(lab);
  cycleEpoch(lab, "join");
  assert.equal(lab.spec.epoch?.join, "energy");
  assert.equal(lab.spec.epoch?.post.dim, 3);
  return lab;
}
const finding = (lab: Lab, id: string) => court(lab).findings.find((f) => f.id === id)!;
const turn = (lab: Lab, k: (typeof EPOCH_KNOBS)[number], n: number): void => { for (let i = 0; i < n; i++) cycleEpoch(lab, k); };

test("epoch knobs: every post-change law cycles through its steps and back, and the world stays valid and linkable", () => {
  const lab = epochLab();
  const seq = (k: (typeof EPOCH_KNOBS)[number], read: () => number | undefined, n: number): (number | undefined)[] => {
    const out: (number | undefined)[] = [];
    for (let i = 0; i < n; i++) { cycleEpoch(lab, k); out.push(read()); assert.deepEqual(validate(lab.spec), [], `${k} step ${i}`); }
    return out;
  };
  const post = () => lab.spec.epoch!.post;
  assert.deepEqual(seq("loss", () => post().loss, 4), [0.01, 0.03, 0.1, 0]);
  assert.deepEqual(seq("noise", () => post().noise, 3), [0.02, 0.06, 0]);
  assert.deepEqual(seq("spread", () => post().spread, 9), [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, undefined]);
  assert.deepEqual(seq("lossPow", () => post().lossPow, 4), [0.5, 1.5, 2, undefined]);
  assert.deepEqual(seq("noisePow", () => post().noisePow, 4), [0.5, 1.5, 2, undefined]);
  // the first regime is never touched by any of them
  const base = lawsOf(lab.spec);
  assert.equal(base.loss, 0); assert.equal(base.noise, 0); assert.equal(base.spread, undefined); assert.equal(base.lossPow, undefined); assert.equal(base.noisePow, undefined);
  // a fully dressed epoch survives the link and reads back identically
  turn(lab, "loss", 2); turn(lab, "noise", 1); turn(lab, "spread", 4); turn(lab, "lossPow", 2); turn(lab, "noisePow", 3);
  const back = decodeWorld(encodeWorld(lab.spec));
  assert.ok(back);
  assert.deepEqual(back?.epoch?.post, lab.spec.epoch?.post);
  assert.deepEqual(lawsAfter(back!), lawsAfter(lab.spec));
  assert.ok(parseWorld(JSON.parse(JSON.stringify(lab.spec))) !== null);
  // no epoch: the knob is a no-op, never a crash
  const bare = newLab(defaultWorld());
  for (const k of EPOCH_KNOBS) cycleEpoch(bare, k);
  assert.equal(bare.spec.epoch, undefined);
});

test("court INFO judges the regime after an epoch: FADE > 1 there creates information, FADE < 1 is a boundary tax", () => {
  const lab = epochLab();
  assert.equal(finding(lab, "info").verdict, "holds");
  cycleEpoch(lab, "noise");                      // noise 0.02 after the change, additive: fine
  assert.equal(finding(lab, "info").verdict, "holds");
  cycleEpoch(lab, "noisePow");                   // 0.5
  let f = finding(lab, "info");
  assert.equal(f.verdict, "permits");
  assert.match(f.line, /EPOCH t60: after it FADE 0\.5/);
  cycleEpoch(lab, "noisePow");                   // 1.5
  f = finding(lab, "info");
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /EPOCH t60: after it FADE 1\.5 creates information/);
  const j = court(lab);
  assert.equal(j.violated, 1, "only INFO breaks: the rest of the world is lawful");
  assert.equal(finding(lab, "energy").verdict, "holds");
  cycleEpoch(lab, "noisePow"); cycleEpoch(lab, "noisePow"); // 2 then AUTO
  assert.equal(lab.spec.epoch?.post.noisePow, undefined);
  assert.equal(finding(lab, "info").verdict, "holds");
});

test("court INFO: a violation after the epoch outranks a boundary tax before it; the old verdicts are unchanged without an epoch", () => {
  const lab = newLab(defaultWorld());
  lab.t = 60;
  lab.spec.laws = { ...lawsOf(lab.spec), noise: 0.02, noisePow: 0.5 };
  setEpoch(lab); cycleEpoch(lab, "join");
  lab.spec.laws = { ...lawsOf(lab.spec), noise: 0.02, noisePow: 0.5 };
  cycleEpoch(lab, "noise"); cycleEpoch(lab, "noisePow"); // the epoch inherited FADE 0.5; one click: post noise 0.02, FADE 1.5
  assert.equal(lawsOf(lab.spec).noisePow, 0.5);
  const f = finding(lab, "info");
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /EPOCH t60: after it FADE 1\.5/);
  delete lab.spec.epoch;
  lab.rev++;
  const g = finding(lab, "info");
  assert.equal(g.verdict, "permits");
  assert.match(g.line, /^△ FADE 0\.5/);
  assert.ok(!/EPOCH/.test(g.line));
});

test("court ENERGY judges a free flux exponent and a non-additive absorption after an epoch", () => {
  const lab = epochLab();
  assert.equal(finding(lab, "energy").verdict, "holds");
  cycleEpoch(lab, "spread");                     // r^-0.5 in D3: Gauss needs r^-2
  let f = finding(lab, "energy");
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /EPOCH t60: after it D3·r\^-0\.5/);
  turn(lab, "spread", 3);                        // 0.5 -> 1 -> 1.5 -> 2
  assert.equal(lab.spec.epoch?.post.spread, 2);
  assert.equal(finding(lab, "energy").verdict, "holds", "r^-2 is exactly what D3 balances");
  cycleEpoch(lab, "loss");                       // loss 0.01, additive: fine
  assert.equal(finding(lab, "energy").verdict, "holds");
  cycleEpoch(lab, "lossPow");                    // 0.5
  f = finding(lab, "energy");
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /EPOCH t60: absorption is not additive after it \(ABSORB 0\.5\)/);
});

test("observatory: THEN·LOSS / NOISE / SPREAD / ABSORB / FADE appear with the epoch, turn the post-change laws, and leave the old buttons where they were", () => {
  const drawn: { t: string; x: number; y: number }[] = [];
  const noop = (): void => undefined;
  const ctx = (): CanvasRenderingContext2D => new Proxy({ font: "10px mono", textAlign: "left" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ onChange() {}, onExit() {}, link: () => "", copy: async () => true } as never);
  o.open(defaultWorld());
  const frame = (): void => { drawn.length = 0; o.draw(ctx(), 1000, 780, 1000, 0.01); };
  const find = (re: RegExp) => drawn.find((d) => re.test(d.t));
  frame();
  assert.equal(find(/^THEN·/), undefined, "no THEN knobs without an epoch");
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(); };
  click(/^EPOCH$/);
  const dim0 = find(/^THEN·DIM/)!, join0 = find(/^JOIN/)!, front0 = find(/^FRONT/)!;
  for (const re of [/^THEN·LOSS·0$/, /^THEN·NOISE·0$/, /^THEN·SPREAD·AUTO$/, /^THEN·ABSORB·AUTO$/, /^THEN·FADE·AUTO$/]) assert.ok(find(re), `${re} is on the toolbar`);
  // the established buttons keep their pixels (the new ones are appended after ORIGIN/FRONT)
  assert.deepEqual([dim0.x, join0.x, front0.x], [find(/^THEN·DIM/)!.x, find(/^JOIN/)!.x, find(/^FRONT/)!.x]);
  click(/^THEN·FADE·AUTO$/); assert.ok(find(/^THEN·FADE·0\.5$/));
  click(/^THEN·ABSORB·AUTO$/); assert.ok(find(/^THEN·ABSORB·0\.5$/));
  click(/^THEN·SPREAD·AUTO$/); assert.ok(find(/^THEN·SPREAD·0\.5$/));
  click(/^THEN·NOISE·0$/); assert.ok(find(/^THEN·NOISE·0\.02$/));
  click(/^THEN·LOSS·0$/); assert.ok(find(/^THEN·LOSS·0\.01$/));
  const lab = o.lab()!;
  assert.deepEqual([lab.spec.epoch?.post.noisePow, lab.spec.epoch?.post.lossPow, lab.spec.epoch?.post.spread, lab.spec.epoch?.post.noise, lab.spec.epoch?.post.loss], [0.5, 0.5, 0.5, 0.02, 0.01]);
  assert.equal(lawsOf(lab.spec).noisePow, undefined, "the first regime is untouched");
  assert.deepEqual(validate(lab.spec), []);
  click(/^EPOCH·t/);
  assert.equal(find(/^THEN·/), undefined, "removing the epoch removes the knobs");
});
