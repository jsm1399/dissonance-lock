import test from "node:test";
import assert from "node:assert/strict";
import { EPOCH_GAP, EPOCH_LATER_MAX, LAWFUL, auditCuts, auditEpoch, auditRay, auditRegimes, joinJump, validateEpochList } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { addEpoch, auditEmitter, clearEpoch, cycleEpoch, epochIndex, newLab, rebuild, resetLaws, setEpoch } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { asTrial, briefOf, checkGoal, decodeTrial, encodeTrial, epochKeepBroken, forge, keepOf } from "../src/lab/forge.js";
import { createObservatory } from "../src/lab/observatory.js";
import { decodeWorld, defaultWorld, encodeWorld, epochsOf, lawsAfter, lawsOf, parseWorld, regimesOf, validate, wellIds } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
const close = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${a} vs ${b}`);
const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const finding = (lab: Lab, id: string) => court(lab).findings.find((f) => f.id === id)!;

/** default world, change 1 at t60 (D2→D3) and change 2 at t120 (D3→D4); both joins flux-continuous unless asked */
function twoRegimes(join1: "flux" | "energy" = "flux", join2: "flux" | "energy" = "flux"): Lab {
  const lab = newLab(defaultWorld());
  lab.t = 60; setEpoch(lab);
  lab.t = 120; assert.equal(addEpoch(lab), null);
  if (join1 === "energy") { lab.t = 60; cycleEpoch(lab, "join"); }
  if (join2 === "energy") { lab.t = 120; cycleEpoch(lab, "join"); }
  lab.t = 60;
  return lab;
}

test("auditRegimes: with two regimes it is exactly auditCuts (both joins, with absorption and a well)", () => {
  const segs = [{ domain: "root", length: 14 }, { domain: "d1", length: 12 }, { domain: "w", length: 8 }, { domain: "root", length: 26 }];
  const wells = new Set(["w"]);
  for (const join of ["flux", "energy"] as const) for (const [a, b] of [[L(), L({ dim: 3 })], [L({ dim: 4, loss: 0.01 }), L({ dim: 2, noise: 0.06, gauss: "leaky" })]]) {
    for (const cut of [5, 20, 33]) {
      const x = auditCuts(a, b, join, false, [cut], segs, wells, 100, 60);
      const y = auditRegimes([a, b], [join], 0, [cut], segs, wells, 100, 60);
      for (const k of ["delivered", "absorbedTotal", "relResidual", "intensity", "fidelity", "verdict"] as const) assert.deepEqual(y[k], x[k], `${join} cut ${cut} ${k}`);
      const z = auditEpoch(a, b, join, segs, wells, 100, 60, cut);
      close(y.relResidual, z.relResidual);
      assert.equal(y.epoch?.seams?.length, 1);
      close(y.epoch?.jump ?? 0, x.epoch?.jump ?? 0);
    }
  }
});

test("auditRegimes: three regimes — energy joins conserve across both seams, flux joins book each seam's jump", () => {
  const segs = [{ domain: "root", length: 70 }];
  const regs = [L(), L({ dim: 3 }), L({ dim: 4 })];
  const en = auditRegimes(regs, ["energy", "energy"], 0, [10, 30], segs, new Set(), 100, 70);
  assert.equal(en.verdict, "conserved");
  assert.equal(en.epoch?.crossings, 2);
  assert.ok(en.epoch?.seams?.every((s) => Math.abs(s.jump) < 1e-12));
  const fl = auditRegimes(regs, ["flux", "flux"], 0, [10, 30], segs, new Set(), 100, 70);
  assert.equal(fl.verdict, "created");
  const s = fl.epoch!.seams!;
  assert.deepEqual(s.map((q) => [q.from, q.to]), [[2, 3], [3, 4]]);
  close(s[0].jump, joinJump(regs[0], regs[1], "flux", 10));
  assert.ok(s[1].jump > 0);
  close(fl.relResidual, s[0].jump + s[1].jump, 1e-9);        // no absorption: what the run created is the sum of its seams
  // a mixed run: only the flux seam creates
  const mix = auditRegimes(regs, ["energy", "flux"], 0, [10, 30], segs, new Set(), 100, 70);
  assert.ok(Math.abs(mix.epoch!.seams![0].jump) < 1e-12 && mix.epoch!.seams![1].jump > 0);
  // a pulse born in regime 2 crosses nothing
  const late = auditRegimes(regs, ["flux", "flux"], 2, [], segs, new Set(), 100, 70);
  assert.equal(late.epoch, undefined);
  close(late.relResidual, auditRay(regs[2], segs, new Set(), 100, 70).relResidual);
  // cuts past the pulse's reach (or at the origin) are ignored
  const far = auditRegimes(regs, ["flux", "flux"], 0, [0, 90], segs, new Set(), 100, 70);
  assert.equal(far.epoch, undefined);
});

test("validateEpochList: ascending times, gaps, a cap, and no front once there are several", () => {
  const e = (t: number, extra: object = {}) => ({ t, join: "energy" as const, post: { dim: 3, loss: 0, noise: 0, gauss: "holds" as const }, ...extra });
  assert.deepEqual(validateEpochList([e(30), e(60), e(90), e(120)]), []);
  assert.ok(validateEpochList([e(30), e(60), e(90), e(120), e(150)]).length > 0, `at most ${1 + EPOCH_LATER_MAX}`);
  assert.ok(validateEpochList([e(60), e(40)]).length > 0, "not ascending");
  assert.ok(validateEpochList([e(60), e(60)]).length > 0, "same time");
  assert.ok(validateEpochList([e(60), e(60 + EPOCH_GAP - 0.5)]).length > 0, "closer than the gap");
  assert.deepEqual(validateEpochList([e(60), e(60 + EPOCH_GAP)]), []);
  const front = { front: { x: 50, y: 50, speed: 6 } };
  assert.deepEqual(validateEpochList([e(60, front)]), [], "a lone front stays legal");
  assert.ok(validateEpochList([e(60, front), e(90)]).length > 0);
  assert.ok(validateEpochList([e(60), e(90, front)]).length > 0);
});

test("world: several changes survive the link, stay compact, old single-epoch links are unchanged, malformed lists are refused", () => {
  const lab = twoRegimes("energy", "flux");
  lab.t = 120; cycleEpoch(lab, "loss"); cycleEpoch(lab, "spread");
  lab.t = 150; assert.equal(addEpoch(lab), null);
  assert.deepEqual(validate(lab.spec), []);
  const back = decodeWorld(encodeWorld(lab.spec));
  assert.ok(back);
  assert.deepEqual(back?.later, lab.spec.later);
  assert.deepEqual(back?.epoch, lab.spec.epoch);
  assert.equal(epochsOf(back!).length, 3);
  assert.deepEqual(regimesOf(back!), regimesOf(lab.spec));
  assert.ok(encodeWorld(lab.spec).length < 1800, "link stays compact");
  // a single-epoch world writes no `later` key at all
  const one = newLab(defaultWorld()); one.t = 60; setEpoch(one);
  assert.equal("later" in JSON.parse(JSON.stringify(decodeWorld(encodeWorld(one.spec)))), false);
  // malformed
  const bad = (f: (w: WorldSpec) => void): boolean => { const c = clone(lab.spec); f(c); return parseWorld(c) === null; };
  assert.ok(bad((w) => { w.later![0].t = w.epoch!.t; }));
  assert.ok(bad((w) => { w.later![1].t = 10; }));
  assert.ok(bad((w) => { (w as { later: unknown }).later = 5; }));
  assert.ok(bad((w) => { (w as { later: unknown }).later = [null]; }));
  assert.ok(bad((w) => { w.later![0].post.dim = 9; }));
  assert.ok(bad((w) => { delete w.epoch; }), "later changes need a first one");
  assert.ok(bad((w) => { w.later![0].front = { x: 1, y: 1, speed: 6 }; }));
  assert.ok(bad((w) => { w.later!.push(...w.later!, ...w.later!); }), "too many");
  assert.equal(parseWorld({ ...clone(lab.spec), later: [] }) !== null, true, "an empty list is just no later changes");
});

test("lab: addEpoch refusals, the knobs edit the change in force at the scrub time, removing one keeps the rest", () => {
  const lab = newLab(defaultWorld());
  lab.t = 60;
  assert.match(addEpoch(lab) ?? "", /press EPOCH first/);
  setEpoch(lab);
  assert.match(addEpoch(lab) ?? "", /scrub past t 60/);
  lab.t = 60.4; assert.match(addEpoch(lab) ?? "", /scrub past/, "rounds to 60: not after");
  lab.t = 120; assert.equal(addEpoch(lab), null);
  assert.equal(lab.spec.later?.[0].post.dim, 4, "the new regime starts from the last one, one dimension up");
  assert.equal(lab.spec.later?.[0].join, "flux");
  lab.t = 100; assert.match(addEpoch(lab) ?? "", /scrub past t 120/);
  lab.t = 180; assert.equal(addEpoch(lab), null);
  lab.t = 200; assert.equal(addEpoch(lab), null);
  lab.t = 220; assert.match(addEpoch(lab) ?? "", /at most 4/);
  assert.equal(epochsOf(lab.spec).length, 4);
  // knobs
  lab.t = 30; assert.equal(epochIndex(lab), 0);
  lab.t = 60; assert.equal(epochIndex(lab), 0);
  lab.t = 150; assert.equal(epochIndex(lab), 1);
  cycleEpoch(lab, "join");
  assert.deepEqual(epochsOf(lab.spec).map((e) => e.join), ["flux", "energy", "flux", "flux"]);
  assert.equal(epochsOf(lab.spec)[3].post.dim, 6);
  cycleEpoch(lab, "dim", 3);
  assert.equal(epochsOf(lab.spec)[3].post.dim, 2, "an explicit index wins over the scrub time, and DIM wraps 6 -> 2");
  assert.deepEqual(validate(lab.spec), []);
  // removal
  lab.t = 150; clearEpoch(lab);                     // removes the change in force (the second one)
  assert.deepEqual(epochsOf(lab.spec).map((e) => e.t), [60, 180, 200]);
  lab.t = 30; clearEpoch(lab);                      // the first one: the next becomes the first
  assert.deepEqual(epochsOf(lab.spec).map((e) => e.t), [180, 200]);
  assert.equal(lab.spec.epoch?.t, 180);
  clearEpoch(lab, 0); clearEpoch(lab, 0);
  assert.equal(lab.spec.epoch, undefined);
  assert.equal(lab.spec.later, undefined);
  assert.deepEqual(validate(lab.spec), []);
  const l2 = twoRegimes(); resetLaws(l2);
  assert.equal(l2.spec.epoch, undefined); assert.equal(l2.spec.later, undefined);
  // a front cannot have company
  const f = newLab(defaultWorld()); f.t = 60; setEpoch(f); f.spec.epoch!.front = { x: 50, y: 50, speed: 6 }; rebuild(f);
  f.t = 100; assert.match(addEpoch(f) ?? "", /front stands alone/);
});

test("lab edit storm: random changes, joins, knobs and removals never break validity or the link", () => {
  const lab = newLab(defaultWorld());
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const knobs = ["dim", "gauss", "join", "loss", "noise", "spread", "lossPow", "noisePow"] as const;
  for (let i = 0; i < 400; i++) {
    lab.t = Math.round(rnd() * 240);
    const r = rnd();
    if (r < 0.15) { if (!lab.spec.epoch) setEpoch(lab); else addEpoch(lab); }
    else if (r < 0.3) clearEpoch(lab);
    else cycleEpoch(lab, knobs[Math.floor(rnd() * knobs.length)]);
    assert.deepEqual(validate(lab.spec), [], `step ${i}`);
    assert.ok(parseWorld(clone(lab.spec)) !== null, `parse ${i}`);
    assert.ok(court(lab).findings.length === 5);
  }
  const back = decodeWorld(encodeWorld(lab.spec));
  assert.ok(back);
  assert.deepEqual(regimesOf(back!), regimesOf(lab.spec));
});

test("lab audit: a pulse crossing two changes is booked regime by regime; a later pulse sees the last regime only", () => {
  const lab = newLab(defaultWorld());
  // e1 (12,12) pulses every 4 s; the pulse launched at t60 reaches the probe (50,50) about 9 s later
  const mk = (j1: "flux" | "energy", j2: "flux" | "energy") => {
    lab.spec.epoch = { t: 62, join: j1, post: { dim: 3, loss: 0, noise: 0, gauss: "holds" } };
    lab.spec.later = [{ t: 65, join: j2, post: { dim: 4, loss: 0, noise: 0, gauss: "holds" } }];
    rebuild(lab);
  };
  lab.t = 61;
  mk("energy", "energy");
  let a = auditEmitter(lab, "e1")!.audit;
  assert.equal(a.epoch?.crossings, 2);
  const [s1, s2] = a.epoch!.seams!;
  assert.ok(s1.rc > 9 && s1.rc < 15, `first seam at ${s1.rc}`);
  assert.ok(s2.rc > 26 && s2.rc < 34 && s2.rc > s1.rc, `second seam at ${s2.rc}`);
  assert.deepEqual([s1.from, s1.to, s2.from, s2.to], [2, 3, 3, 4]);
  assert.equal(a.verdict, "conserved");
  mk("flux", "flux");
  a = auditEmitter(lab, "e1")!.audit;
  assert.equal(a.verdict, "created");
  assert.ok((a.epoch?.jump ?? 0) > 0);
  mk("energy", "flux");
  a = auditEmitter(lab, "e1")!.audit;
  assert.ok(Math.abs(a.epoch!.seams![0].jump) < 1e-12 && a.epoch!.seams![1].jump > 0);
  // a pulse launched after both changes: the last regime, no seam
  lab.t = 70;
  a = auditEmitter(lab, "e1")!.audit;
  assert.equal(a.epoch, undefined);
  assert.equal(a.verdict, auditRay(lawsAfter(lab.spec), [], wellIds(lab.spec), 100, a.r).verdict);
  // a pulse that arrives before the first change sees the base laws
  lab.spec.epoch!.t = 200; lab.spec.later![0].t = 210; rebuild(lab); lab.t = 61;
  a = auditEmitter(lab, "e1")!.audit;
  assert.equal(a.epoch, undefined);
  assert.equal(a.verdict, "conserved");
});

test("court ENERGY judges every consecutive pair of regimes and names the violated seam", () => {
  let lab = twoRegimes("energy", "energy");
  let f = finding(lab, "energy");
  assert.equal(f.verdict, "holds");
  assert.match(f.line, /EPOCH 1\/2 t60 D2→D3 conserves energy in flight · EPOCH 2\/2 t120 D3→D4 conserves energy in flight/);
  assert.equal(court(lab).clean, true);
  // only the second seam is a flux join
  lab = twoRegimes("energy", "flux");
  f = finding(lab, "energy");
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /EPOCH 2\/2 t120 D3→D4: flux join adds \+\d+% energy at r 3 · JOIN ENERGY fixes/);
  lab.t = 120; cycleEpoch(lab, "join");               // the knob edits the change in force
  assert.equal(court(lab).clean, true, "fixing the named seam is enough");
  // only the first
  lab = twoRegimes("flux", "energy");
  f = finding(lab, "energy");
  assert.match(f.line, /EPOCH 1\/2 t60 D2→D3: flux join/);
  // both: the first in time is named, fixing it surfaces the second
  lab = twoRegimes("flux", "flux");
  assert.match(finding(lab, "energy").line, /EPOCH 1\/2 t60/);
  lab.t = 60; cycleEpoch(lab, "join");
  assert.match(finding(lab, "energy").line, /EPOCH 2\/2 t120/);
  lab.t = 120; cycleEpoch(lab, "join");
  assert.equal(court(lab).clean, true);
  // a broken law AFTER the second change
  lab = twoRegimes("energy", "energy");
  lab.t = 120; cycleEpoch(lab, "gauss", 1); cycleEpoch(lab, "gauss", 1);   // holds -> leaky -> runaway
  f = finding(lab, "energy");
  assert.match(f.line, /EPOCH 2\/2 t120: after it D4·runaway CREATES/);
  // a single change keeps the old wording
  const one = newLab(defaultWorld()); one.t = 60; setEpoch(one);
  assert.match(finding(one, "energy").line, /EPOCH t60 D2→D3: flux join/);
});

test("court INFO judges the regime after the SECOND change too", () => {
  const lab = twoRegimes("energy", "energy");
  assert.equal(finding(lab, "info").verdict, "holds");
  lab.t = 120;
  cycleEpoch(lab, "noise"); cycleEpoch(lab, "noisePow");  // noise 0.02 then FADE 0.5 after change 2 (it inherited the 1st regime's absence of exponents)
  cycleEpoch(lab, "noisePow");                             // 1.5: cutting a channel improves it
  const f = finding(lab, "info");
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /EPOCH 2\/2 t120: after it FADE 1\.5 creates information/);
  assert.equal(lawsOf(lab.spec).noisePow, undefined);
  assert.equal(epochsOf(lab.spec)[0].post.noisePow, undefined, "the first change is untouched");
});

test("forge court goal: a two-change world seals, and every way of deleting or bending a later change is refused", () => {
  const start = twoRegimes("flux", "flux").spec;
  const GOAL = { kind: "court" as const };
  const k = keepOf(start, GOAL);
  assert.equal(k.epoch?.later?.length, 1);
  assert.deepEqual([k.epoch?.later?.[0].t, k.epoch?.later?.[0].dimAfter], [120, 4]);
  const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = 60; return l; };
  assert.equal(checkGoal(labOf(start), GOAL, k).ok, false, "condemned at the start");
  const fixed = labOf(start);
  cycleEpoch(fixed, "join", 0); cycleEpoch(fixed, "join", 1);
  assert.equal(checkGoal(fixed, GOAL, k).ok, true);
  const r = forge("", GOAL, 60, start, fixed.spec);
  assert.ok(r.ok, r.ok ? "" : r.why);
  const back = r.ok ? decodeTrial(encodeTrial(r.trial)) : null;
  assert.ok(back, "the sealed trial round-trips through its link");
  assert.ok(back && asTrial(back));
  assert.match(briefOf(GOAL, k), /So do the 1 later change \(t 120 →D4\)/);
  const shortcuts: [string, (l: Lab) => void][] = [
    ["delete the later change", (l) => clearEpoch(l, 1)],
    ["delete the first change", (l) => clearEpoch(l, 0)],
    ["LAWFUL", (l) => resetLaws(l)],
    ["move the later change", (l) => { l.spec.later![0].t = 150; rebuild(l); }],
    ["bring in another dimension", (l) => { while (l.spec.later![0].post.dim === 4) cycleEpoch(l, "dim", 1); }],
    ["add a third change", (l) => { l.t = 200; addEpoch(l); }],
  ];
  for (const [name, f] of shortcuts) {
    const l = labOf(fixed.spec);
    f(l);
    const chk = checkGoal(l, GOAL, k);
    assert.equal(chk.ok, false, `${name} must be refused (${chk.status})`);
    assert.ok(epochKeepBroken(l, k.epoch) !== null, `${name}: refused by the epoch keep`);
    assert.equal(forge("", GOAL, 60, start, l.spec).ok, false, `forge must not seal: ${name}`);
  }
  // the bare court accepts deleting the later change (so it is the keep that refuses it)
  const bare = labOf(fixed.spec); clearEpoch(bare, 1);
  assert.equal(court(bare).clean, true);
});

test("forge keep: a measured exponent of the SECOND regime stays (it must be repaired by the length law, not by lowering it)", () => {
  const l = twoRegimes("energy", "energy");
  l.t = 120; cycleEpoch(l, "loss"); cycleEpoch(l, "loss"); cycleEpoch(l, "loss");   // loss 0.1 after change 2
  cycleEpoch(l, "lossPow");                                                          // ABSORB 0.5: not additive, so condemned
  const GOAL = { kind: "court" as const };
  const start = clone(l.spec);
  assert.equal(court(newLab(clone(start))).clean, false);
  const k = keepOf(start, GOAL);
  assert.equal(k.epoch?.later?.[0].post?.loss, 0.1);
  const lowered = newLab(clone(start)); lowered.t = 120; cycleEpoch(lowered, "loss");   // 0.1 -> 0: passes the bare court
  assert.equal(court(lowered).clean, true, "the bare court accepts it: nothing is absorbed any more");
  assert.match(epochKeepBroken(lowered, k.epoch) ?? "", /LOSS is measured at 0\.1/);
  const honest = newLab(clone(start)); honest.t = 120;
  cycleEpoch(honest, "lossPow"); cycleEpoch(honest, "lossPow"); cycleEpoch(honest, "lossPow");   // 0.5 -> 1.5 -> 2 -> AUTO
  assert.equal(honest.spec.later![0].post.lossPow, undefined);
  assert.equal(court(honest).clean, true);
  assert.equal(epochKeepBroken(honest, k.epoch), null);
});

test("observatory: +EPOCH appends a change at the scrub time, the knobs follow the scrub time, the timeline marks every change", () => {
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
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(); };
  frame();
  assert.equal(find(/^\+EPOCH$/), undefined, "no +EPOCH before the first change");
  const lab = o.lab()!;
  lab.t = 60; frame();
  click(/^EPOCH$/);
  assert.ok(find(/^EPOCH·t60$/), "a single change keeps its old label");
  assert.ok(find(/^\+EPOCH$/));
  assert.ok(find(/^D3$/), "timeline marker names the dimension the change brings in");
  click(/^\+EPOCH$/);                                    // same scrub time: refused
  assert.equal(epochsOf(lab.spec).length, 1);
  lab.t = 120; frame();
  click(/^\+EPOCH$/);
  assert.equal(epochsOf(lab.spec).length, 2);
  assert.ok(find(/^EPOCH·2\/2·t120$/));
  assert.ok(find(/^D4$/) && find(/^D3$/), "both changes are marked");
  assert.equal(court(lab).findings.find((f) => f.id === "energy")?.verdict, "violated");
  click(/^JOIN·FLUX$/);                                  // edits change 2 (scrub time is in it)
  assert.deepEqual(epochsOf(lab.spec).map((e) => e.join), ["flux", "energy"]);
  lab.t = 70; frame();
  assert.ok(find(/^EPOCH·1\/2·t60$/));
  click(/^JOIN·FLUX$/);                                  // now change 1
  assert.deepEqual(epochsOf(lab.spec).map((e) => e.join), ["energy", "energy"]);
  assert.equal(court(lab).clean, true);
  click(/^EPOCH·1\/2·t60$/);                             // removes the change in force
  assert.equal(epochsOf(lab.spec).length, 1);
  assert.equal(lab.spec.epoch?.t, 120);
  assert.deepEqual(validate(lab.spec), []);
  // a front forbids company
  lab.t = 130; frame();
  click(/^FRONT$/);
  assert.ok(lab.spec.epoch?.front);
  assert.equal(find(/^\+EPOCH$/), undefined, "a front stands alone");
});
