import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL, auditEpoch, auditRay, joinJump, postLaws, splitSegments } from "../src/core/laws/index.js";
import type { EpochDef, Laws } from "../src/core/laws/index.js";
import { clearEpoch, cycleEpoch, newLab, rebuild, resetLaws, setEpoch, auditEmitter } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { decodeWorld, defaultWorld, encodeWorld, lawsAfter, parseWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
const close = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${a} vs ${b}`);
const segs = [{ domain: "root", length: 20 }, { domain: "d1", length: 12 }, { domain: "root", length: 28 }];

test("splitSegments: lengths and domains are preserved around the cut", () => {
  const [a, b] = splitSegments(segs, 26);
  assert.deepEqual(a, [{ domain: "root", length: 20 }, { domain: "d1", length: 6 }]);
  assert.deepEqual(b, [{ domain: "d1", length: 6 }, { domain: "root", length: 28 }]);
  assert.deepEqual(splitSegments(segs, 0)[0], []);
  assert.equal(splitSegments(segs, 1000)[1].length, 0);
});

test("epoch audit: same laws before and after reproduce the plain audit exactly", () => {
  for (const loss of [0, 0.03]) {
    const l = L({ dim: 3, loss });
    const plain = auditRay(l, segs, new Set(), 100, 60);
    for (const join of ["flux", "energy"] as const) for (const rc of [5, 26, 59]) {
      const e = auditEpoch(l, l, join, segs, new Set(), 100, 60, rc);
      close(e.delivered, plain.delivered, 1e-12);
      close(e.absorbedTotal, plain.absorbedTotal, 1e-12);
      assert.equal(e.verdict, "conserved");
      close(e.epoch?.jump ?? 0, 0, 1e-12);
    }
  }
});

test("epoch audit: before/after the change degenerate to a single regime", () => {
  const a = L({ dim: 2 }), b = L({ dim: 4, gauss: "leaky" });
  const early = auditEpoch(a, b, "flux", segs, new Set(), 100, 60, 60);
  const late = auditEpoch(a, b, "flux", segs, new Set(), 100, 60, 0);
  assert.deepEqual(early.verdict, auditRay(a, segs, new Set(), 100, 60).verdict);
  assert.equal(early.epoch, undefined);
  assert.equal(late.verdict, auditRay(b, segs, new Set(), 100, 60).verdict);
});

test("join rule: a dimension change conserves energy only if the join is energy-continuous", () => {
  for (const [d1, d2] of [[2, 3], [3, 2], [2, 5], [6, 3]]) {
    const a = L({ dim: d1 }), b = L({ dim: d2 });
    for (const rc of [3, 10, 30]) {
      assert.ok(Math.abs(joinJump(a, b, "flux", rc)) > 1e-3, `D${d1}→D${d2} r${rc}`);
      close(joinJump(a, b, "energy", rc), 0, 1e-12);
    }
    const flux = auditEpoch(a, b, "flux", segs, new Set(), 100, 60, 20);
    const en = auditEpoch(a, b, "energy", segs, new Set(), 100, 60, 20);
    assert.equal(en.verdict, "conserved");
    assert.notEqual(flux.verdict, "conserved");
    assert.equal(flux.verdict, d2 > d1 ? "created" : "destroyed");
  }
});

test("join rule: flux-continuity is harmless when only the exponent changes at equal dimension", () => {
  const a = L({ dim: 3 }), b = L({ dim: 3, spread: 2 });
  close(joinJump(a, b, "flux", 10), 0, 1e-12);
  // ...but the new regime still has to balance on its own (r^-2 at D3 does: shell energy ~ r^0)
  assert.equal(auditEpoch(a, b, "flux", segs, new Set(), 100, 60, 20).verdict, "conserved");
  const bad = L({ dim: 3, spread: 3 });
  assert.notEqual(auditEpoch(a, bad, "energy", segs, new Set(), 100, 60, 20).verdict, "conserved");
});

test("epoch audit: absorbed energy and fidelity are booked per regime", () => {
  const a = L({ loss: 0 }), b = L({ loss: 0.05, noise: 0.05 });
  const w = new Set(["d1"]);
  const e = auditEpoch(a, b, "energy", segs, w, 100, 60, 26);
  // only the last 6 units of d1 fall after the change
  close(e.absorbedTotal, 100 * (1 - Math.exp(-0.05 * 6)), 1e-12);
  close(e.fidelity, Math.exp(-0.05 * 6), 1e-12);
  assert.equal(e.verdict, "conserved");
});

test("world: epoch survives encode/decode, defaults to none, malformed epochs are rejected", () => {
  const w = defaultWorld();
  w.epoch = { t: 60, join: "energy", post: { dim: 3, loss: 0, noise: 0, gauss: "holds" } };
  assert.deepEqual(validate(w), []);
  const back = decodeWorld(encodeWorld(w));
  assert.deepEqual(back?.epoch, w.epoch);
  assert.equal(decodeWorld(encodeWorld(defaultWorld()))?.epoch, undefined);
  const bad = (f: (e: EpochDef) => void) => { const c = JSON.parse(JSON.stringify(w)) as WorldSpec; f(c.epoch as EpochDef); return parseWorld(c) === null; };
  assert.ok(bad((e) => { e.t = 0; }));
  assert.ok(bad((e) => { e.t = 999; }));
  assert.ok(bad((e) => { (e as { join: string }).join = "x"; }));
  assert.ok(bad((e) => { e.post.dim = 9; }));
  assert.ok(bad((e) => { e.post.loss = -1; }));
  assert.ok(bad((e) => { (e as { post?: unknown }).post = undefined; }));
  const nul = JSON.parse(JSON.stringify(w)); nul.epoch = null;
  assert.equal(parseWorld(nul), null);
  // arrival-side laws are never carried by an epoch
  const extra = JSON.parse(JSON.stringify(w)); extra.epoch.post.time = "global"; extra.epoch.post.medium = "uniform";
  assert.equal(lawsAfter(parseWorld(extra) as WorldSpec).time, "local");
  assert.equal(postLaws(L({ spread: 2, lossPow: 2 }), { t: 10, join: "flux", post: { dim: 3, loss: 0, noise: 0, gauss: "holds" } }).spread, undefined);
});

test("court: flux-continuous dimension change breaks ENERGY, energy-continuous join holds, witness is named", () => {
  const lab = newLab(defaultWorld());
  lab.t = 60;
  assert.equal(court(lab).clean, true);
  setEpoch(lab);
  assert.equal(lab.spec.epoch?.post.dim, 3);
  assert.equal(lab.spec.epoch?.t, 60);
  const j = court(lab), f = j.findings.find((x) => x.id === "energy");
  assert.equal(f?.verdict, "violated");
  assert.match(f?.line ?? "", /EPOCH t60 D2→D3: flux join adds \+500% energy at r 3/);
  cycleEpoch(lab, "join");
  const h = court(lab).findings.find((x) => x.id === "energy");
  assert.equal(h?.verdict, "holds");
  assert.match(h?.line ?? "", /EPOCH t60 D2→D3 conserves energy in flight/);
  // a new regime that itself breaks Gauss is caught whatever the join
  cycleEpoch(lab, "gauss");
  const g = court(lab).findings.find((x) => x.id === "energy");
  assert.equal(g?.verdict, "violated");
  assert.match(g?.line ?? "", /after it D3·leaky DESTROYS/);
  cycleEpoch(lab, "gauss"); cycleEpoch(lab, "gauss");
  assert.equal(court(lab).findings.find((x) => x.id === "energy")?.verdict, "holds");
  // dropping below the world's axes
  lab.spec.bulk = true; lab.spec.laws = L({ dim: 3 });
  lab.spec.epoch = { t: 60, join: "energy", post: { dim: 2, loss: 0, noise: 0, gauss: "holds" } };
  rebuild(lab);
  assert.match(court(lab).findings.find((x) => x.id === "energy")?.line ?? "", /DIM 2 holds only 2 axes/);
  resetLaws(lab);
  assert.equal(lab.spec.epoch, undefined);
});

test("lab: audit follows the shell across the change (before / straddling / after)", () => {
  const lab = newLab(defaultWorld());
  lab.probe = [40, 30];   // 33 units from e1, clear of every domain: arrival 5.5 s after launch
  lab.sel = { kind: "emitter", id: "e1" };
  const post = { dim: 3, loss: 0, noise: 0, gauss: "holds" as const };
  lab.t = 12;             // e1's latest pulse launched at 12 s
  lab.spec.epoch = { t: 100, join: "flux", post };
  rebuild(lab);
  let au = auditEmitter(lab, "e1");
  assert.ok(au && au.audit.epoch === undefined && au.audit.verdict === "conserved", "arrives before the change: one regime");
  lab.spec.epoch = { t: 14, join: "flux", post };
  rebuild(lab);
  au = auditEmitter(lab, "e1");
  assert.ok(au?.audit.epoch, "in flight when the epoch strikes: carries an epoch note");
  assert.ok(au.audit.epoch.rc > 5 && au.audit.epoch.rc < au.audit.r, `rc ${au.audit.epoch.rc}`);
  assert.equal(au.audit.verdict, "created");
  assert.ok(au.audit.epoch.jump > 0);
  cycleEpoch(lab, "join");
  assert.equal(auditEmitter(lab, "e1")?.audit.verdict, "conserved");
  lab.spec.epoch = { t: 5, join: "flux", post };
  rebuild(lab);
  au = auditEmitter(lab, "e1");
  assert.ok(au && au.audit.epoch === undefined && au.audit.verdict === "conserved", "launched after the change: pure new regime");
});

test("lab: epoch controls keep the world valid under an edit storm", () => {
  const lab = newLab(defaultWorld());
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 200; i++) {
    lab.t = rnd() * 240;
    const r = rnd();
    if (r < 0.3) setEpoch(lab);
    else if (r < 0.4) clearEpoch(lab);
    else if (r < 0.6) cycleEpoch(lab, "dim");
    else if (r < 0.75) cycleEpoch(lab, "gauss");
    else if (r < 0.9) cycleEpoch(lab, "join");
    else resetLaws(lab);
    assert.deepEqual(validate(lab.spec), [], `invalid after step ${i}`);
    assert.ok(parseWorld(JSON.parse(JSON.stringify(lab.spec))) !== null);
    court(lab);
  }
  assert.ok(decodeWorld(encodeWorld(lab.spec)));
});
