import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL, auditCuts, auditEpoch, auditRay, frontCuts, validateEpoch } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { StrataTree, march } from "../src/core/strata/index.js";
import { FRONT_STEPS, addDomain, auditEmitter, clearEpoch, cycleFront, moveFront, moveSel, newLab, rebuild, setEpoch } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS } from "../src/lab/trials.js";
import { decodeWorld, encodeWorld, parseWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
const close = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${a} vs ${b}`);
const segs = [{ domain: "root", length: 20 }, { domain: "d1", length: 12 }, { domain: "root", length: 28 }];

test("auditCuts: one cut equals auditEpoch exactly; no cut equals the single regime", () => {
  const a = L({ dim: 2, loss: 0.02 }), b = L({ dim: 4, loss: 0.05, noise: 0.04 });
  const w = new Set(["d1"]);
  for (const join of ["flux", "energy"] as const) for (const rc of [3, 20, 26, 55]) {
    const x = auditCuts(a, b, join, false, [rc], segs, w, 100, 60), y = auditEpoch(a, b, join, segs, w, 100, 60, rc);
    close(x.delivered, y.delivered, 1e-12); close(x.absorbedTotal, y.absorbedTotal, 1e-12); close(x.fidelity, y.fidelity, 1e-12);
    close(x.epoch?.jump ?? 0, y.epoch?.jump ?? 0, 1e-12);
    assert.equal(x.verdict, y.verdict);
  }
  const none = auditCuts(a, b, "flux", false, [], segs, w, 100, 60), plain = auditRay(a, segs, w, 100, 60);
  close(none.delivered, plain.delivered, 1e-12); assert.equal(none.epoch, undefined);
  const fresh = auditCuts(a, b, "flux", true, [], segs, w, 100, 60), plainB = auditRay(b, segs, w, 100, 60);
  close(fresh.delivered, plainB.delivered, 1e-12);
});

test("auditCuts: same laws on both sides never create energy, however often the pulse crosses", () => {
  const l = L({ dim: 3, loss: 0.03 });
  for (const join of ["flux", "energy"] as const) {
    const a = auditCuts(l, l, join, false, [5, 22, 31, 47], segs, new Set(), 100, 60);
    assert.equal(a.verdict, "conserved");
    close(a.epoch?.jump ?? 0, 0, 1e-12);
    assert.equal(a.epoch?.crossings, 4);
  }
});

test("auditCuts: an energy join conserves across many crossings; a flux join across a dimension change does not", () => {
  const a = L({ dim: 2 }), b = L({ dim: 3 });
  const en = auditCuts(a, b, "energy", false, [10, 25, 40], segs, new Set(), 100, 60);
  assert.equal(en.verdict, "conserved");
  const fl = auditCuts(a, b, "flux", false, [10, 25], segs, new Set(), 100, 60);
  assert.notEqual(fl.verdict, "conserved");
  assert.equal(fl.epoch?.crossings, 2);
});

test("frontCuts: analytic crossings on a chord (pulse speed 6, front speed 12 from the emitter)", () => {
  const from = [0, 0], to = [60, 0];
  const trace = (t0: number) => Array.from({ length: 61 }, (_, s) => [s, t0 + s / 6] as [number, number]);
  const f = { x: 0, y: 0, speed: 12 };
  // g(s) = t0 - T + s (1/6 - 1/12): crosses at s = (T - t0) * 12
  const r = frontCuts(trace(8), from, to, 10, f);
  assert.equal(r.startsNew, false); assert.equal(r.cuts.length, 1); close(r.cuts[0], 24, 1e-9);
  assert.equal(frontCuts(trace(4), from, to, 10, f).cuts.length, 0, "crossing beyond the receiver");
  // a front slower than the pulse never catches it
  const slow = frontCuts(trace(8), from, to, 10, { x: 0, y: 0, speed: 3 });
  assert.equal(slow.cuts.length, 0); assert.equal(slow.startsNew, false);
  // launched after the change started: new regime from the start, no crossing
  const late = frontCuts(trace(12), from, to, 10, f);
  assert.equal(late.startsNew, true); assert.equal(late.cuts.length, 0);
  // origin mid-chord: old, new, old (two crossings)
  const mid = frontCuts(Array.from({ length: 61 }, (_, s) => [s, 40 + s / 6] as [number, number]), [20, 50], [80, 50], 41, { x: 50, y: 50, speed: 3 });
  assert.equal(mid.cuts.length, 2); close(mid.cuts[0], 22, 1e-9); close(mid.cuts[1], 54, 1e-9);
});

const flat = (): Lab => {
  const spec: WorldSpec = {
    v: 1, rootSpeed: 6, domains: [],
    emitters: [{ id: "E", domain: "root", pos: [20, 50], period: 4, phase: 0, hue: 190 }],
    laws: { ...LAWFUL, dim: 2 },
    epoch: { t: 41, join: "flux", post: { dim: 3, loss: 0, noise: 0, gauss: "holds" } },
  };
  const lab = newLab(spec);
  lab.probe = [80, 50];
  lab.t = 41.5;
  return lab;
};

test("lab: a very fast front reproduces the simultaneous epoch; a slow one lets the pulse escape; a distant one cuts it late", () => {
  const sim = flat();
  const a0 = auditEmitter(sim)!.audit;
  assert.ok(a0.epoch && Math.abs(a0.epoch.rc - 6) < 1.1);
  const fast = flat(); fast.spec.epoch!.front = { x: 20, y: 50, speed: 1000 }; rebuild(fast);
  const a1 = auditEmitter(fast)!.audit;
  assert.ok(a1.epoch, "front crossing found");
  assert.ok(Math.abs(a1.epoch.rc - a0.epoch.rc) < 1.2, `${a1.epoch.rc} vs ${a0.epoch.rc}`);
  assert.ok(Math.abs(a1.epoch.jump - a0.epoch.jump) / Math.abs(a0.epoch.jump) < 0.2);
  assert.equal(a1.epoch.crossings, 1);
  const slow = flat(); slow.spec.epoch!.front = { x: 20, y: 50, speed: 3 }; rebuild(slow);
  const a2 = auditEmitter(slow)!.audit;
  assert.equal(a2.epoch, undefined); assert.equal(a2.verdict, "conserved", "the pulse never met the new laws");
  const far = flat(); far.spec.epoch!.front = { x: 100, y: 50, speed: 6 }; rebuild(far);
  const a3 = auditEmitter(far)!.audit;
  close(a3.epoch!.rc, 43, 0.02);
});

test("lab: a front starting mid-chord can cut one pulse twice (old, new, old)", () => {
  const lab = flat();
  lab.spec.epoch!.front = { x: 50, y: 50, speed: 3 };
  rebuild(lab);
  const a = auditEmitter(lab)!.audit;
  assert.equal(a.epoch?.crossings, 2);
  assert.notEqual(a.verdict, "conserved", "a flux join across D2→D3→D2 does not return the energy");
  lab.spec.epoch!.join = "energy"; rebuild(lab);
  assert.equal(auditEmitter(lab)!.audit.verdict, "conserved");
});

test("front: validation, link round-trip and malformed rejection", () => {
  const lab = flat();
  lab.spec.epoch!.front = { x: 33.3333, y: 66.6667, speed: 9 };
  assert.deepEqual(validate(lab.spec), []);
  const back = decodeWorld(encodeWorld(lab.spec));
  assert.ok(back);
  assert.deepEqual(back?.epoch?.front, { x: 33.333, y: 66.667, speed: 9 });
  const bad = (f: unknown) => { const w = JSON.parse(JSON.stringify(lab.spec)) as WorldSpec; (w.epoch as unknown as { front: unknown }).front = f; return parseWorld(w) === null; };
  assert.ok(bad({ x: 10, y: 10, speed: 0 }));
  assert.ok(bad({ x: 10, y: 10, speed: -3 }));
  assert.ok(bad({ x: 10, y: 10, speed: 1e9 }));
  assert.ok(bad({ x: 150, y: 10, speed: 5 }));
  assert.ok(bad({ x: -1, y: 10, speed: 5 }));
  assert.ok(bad({ x: 10, y: null, speed: 5 }));
  assert.ok(bad("fast"));
  const extra = JSON.parse(JSON.stringify(lab.spec)) as WorldSpec;
  (extra.epoch!.front as unknown as Record<string, unknown>).evil = 1;
  const ok = parseWorld(extra);
  assert.ok(ok); assert.deepEqual(Object.keys(ok?.epoch?.front ?? {}).sort(), ["speed", "x", "y"]);
  assert.deepEqual(validateEpoch({ t: 20, join: "flux", post: lab.spec.epoch!.post }), []);
  assert.equal(parseWorld({ ...lab.spec, epoch: undefined })?.epoch, undefined);
  // old links (no front) are unchanged
  const plain = flat();
  assert.equal(decodeWorld(encodeWorld(plain.spec))?.epoch?.front, undefined);
});

test("lab: FRONT cycles ×0.5 → ×8 → off at the probe; ORIGIN follows the probe; removing the epoch removes the front", () => {
  const lab = flat();
  moveSel(lab, { kind: "probe", id: "probe" }, [44, 22]);
  const seen: (number | null)[] = [];
  for (let i = 0; i < FRONT_STEPS.length + 1; i++) { cycleFront(lab); seen.push(lab.spec.epoch!.front ? lab.spec.epoch!.front.speed / 6 : null); }
  assert.deepEqual(seen, [0.5, 1, 2, 4, 8, null]);
  cycleFront(lab);
  assert.deepEqual([lab.spec.epoch!.front!.x, lab.spec.epoch!.front!.y], [44, 22]);
  moveSel(lab, { kind: "probe", id: "probe" }, [70, 80]);
  assert.equal(moveFront(lab), true);
  assert.deepEqual([lab.spec.epoch!.front!.x, lab.spec.epoch!.front!.y], [70, 80]);
  clearEpoch(lab); assert.equal(lab.spec.epoch, undefined);
  assert.equal(moveFront(lab), false);
  setEpoch(lab); assert.equal(lab.spec.epoch!.front, undefined, "a fresh epoch is simultaneous");
});

const medium = (lab: Lab) => court(lab).findings.find((f) => f.id === "medium")!;

test("court MEDIUM: a front must not outrun the declared LIMIT", () => {
  for (const [limit, mult, bad] of [[2, 1, false], [2, 2, false], [2, 3, true], [4, 4, false], [4, 6, true]] as const) {
    const lab = flat();
    lab.spec.laws = { ...LAWFUL, dim: 2, limit }; lab.spec.epoch!.front = { x: 50, y: 50, speed: 6 * mult }; lab.spec.epoch!.join = "energy"; rebuild(lab);
    const m = medium(lab);
    assert.equal(m.verdict === "violated", bad, `limit x${limit} front x${mult}: ${m.line}`);
    if (bad) assert.match(m.line, /EPOCH front.*limit/);
  }
});

test("court MEDIUM: without a limit the ceiling is the fastest signal the world already carries", () => {
  for (const [mult, bad] of [[0.5, false], [1, false], [2, true]] as const) {
    const lab = flat();
    lab.spec.epoch!.front = { x: 50, y: 50, speed: 6 * mult }; lab.spec.epoch!.join = "energy"; rebuild(lab);
    assert.equal(medium(lab).verdict === "violated", bad, `flat x${mult}`);
  }
  for (const [mult, bad] of [[3, false], [4, true]] as const) {
    const lab = flat();
    addDomain(lab, "fast", [40, 40]);          // a lane x3
    lab.spec.epoch!.front = { x: 50, y: 50, speed: 6 * mult }; lab.spec.epoch!.join = "energy"; rebuild(lab);
    assert.equal(medium(lab).verdict === "violated", bad, `fast lane, front x${mult}`);
  }
  const lab = flat();
  assert.equal(medium(lab).verdict, "holds", "no front: MEDIUM unchanged");
});

test("court: the front does not hide an energy fault, and an honest front is clean", () => {
  const lab = flat();
  lab.spec.epoch!.front = { x: 50, y: 50, speed: 3 }; rebuild(lab);
  const e = court(lab).findings.find((f) => f.id === "energy")!;
  assert.equal(e.verdict, "violated"); assert.match(e.line, /EPOCH/);
  lab.spec.epoch!.join = "energy"; rebuild(lab);
  const j = court(lab);
  assert.equal(j.clean, true, j.findings.map((f) => f.line).join(" | "));
  assert.match(medium(lab).line, /front ×0\.50 within the ceiling/);
});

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
const hooks = () => ({ onChange() {}, onExit() {}, link: () => "x", copy: async () => true, cleared: () => [] as string[], trialLink: () => "x" });

test("observatory: FRONT and ORIGIN appear only with an epoch, work by click, and are not offered in trials", () => {
  const o = createObservatory(hooks());
  o.open(flat().spec);
  const c = mockCtx();
  const frame = (): void => { drawn.length = 0; o.draw(c, 1000, 780, 1000, 0.01); };
  const click = (label: string): void => {
    const hit = drawn.find((d) => d.t === label || d.t.startsWith(`${label}·`));
    assert.ok(hit, `button ${label} is drawn`);
    o.pointerDown(hit.x, hit.y); o.pointerUp(); frame();
  };
  frame();
  assert.ok(drawn.some((d) => d.t === "FRONT"), "FRONT is offered with an epoch");
  assert.ok(!drawn.some((d) => d.t === "ORIGIN"));
  click("FRONT");
  assert.ok(drawn.some((d) => d.t === "FRONT·×0.5") && drawn.some((d) => d.t === "ORIGIN"));
  assert.equal((o.lab() as Lab).spec.epoch?.front?.speed, 3);
  click("FRONT");
  assert.equal((o.lab() as Lab).spec.epoch?.front?.speed, 6);
  for (let i = 0; i < 4; i++) click("FRONT");
  assert.equal((o.lab() as Lab).spec.epoch?.front, undefined, "past ×8 the front is gone");
  // trials: no epoch knobs except the seam's two
  for (const idx of [0, TRIALS.findIndex((t) => t.id === "seam")]) {
    const t = createObservatory(hooks());
    t.openTrial(idx);
    drawn.length = 0; t.draw(mockCtx(), 1000, 780, 1000, 0.01);
    assert.ok(!drawn.some((d) => d.t.startsWith("FRONT") || d.t === "ORIGIN"), `trial ${idx} offers no front`);
    assert.equal((t.lab() as Lab).spec.epoch?.front, undefined);
  }
});

test("front: random edit storm never breaks validity, the audit or the court", () => {
  const lab = flat();
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 120; i++) {
    const r = rnd();
    if (r < 0.2) cycleFront(lab);
    else if (r < 0.35) moveSel(lab, { kind: "probe", id: "probe" }, [rnd() * 100, rnd() * 100]);
    else if (r < 0.45) moveFront(lab);
    else if (r < 0.55) setEpoch(lab);
    else if (r < 0.6) clearEpoch(lab);
    else if (r < 0.7) addDomain(lab, rnd() < 0.5 ? "fast" : "well", [rnd() * 100, rnd() * 100]);
    else if (lab.spec.epoch) lab.spec.epoch.join = lab.spec.epoch.join === "flux" ? "energy" : "flux", rebuild(lab);
    lab.t = 20 + rnd() * 200;
    assert.deepEqual(validate(lab.spec), [], `invalid after step ${i}`);
    assert.ok(parseWorld(lab.spec) !== null);
    const au = auditEmitter(lab);
    if (au) assert.ok(Number.isFinite(au.audit.delivered));
    if (i % 10 === 0) assert.ok(court(lab).findings.length === 5);
  }
});

test("march trace: starts at the emission, ends at the arrival, is monotone, and changes nothing else", () => {
  const t = new StrataTree(2, 6);
  t.add({ id: "f", parent: "root", origin: [50, 50], scale: 1, extent: 15, echoSpeed: 6, rate: 3 });
  const a = march(t, { domain: "root", pos: [10, 50] }, 2, { domain: "root", pos: [90, 50] }, { maxStep: 1 });
  const b = march(t, { domain: "root", pos: [10, 50] }, 2, { domain: "root", pos: [90, 50] }, { maxStep: 1, trace: true });
  assert.equal(a.trace, undefined);
  assert.equal(a.rootTime, b.rootTime); assert.deepEqual(a.segments, b.segments);
  const tr = b.trace!;
  assert.deepEqual(tr[0], [0, 2]); close(tr[tr.length - 1][0], 80, 1e-9); close(tr[tr.length - 1][1], b.rootTime, 1e-12);
  for (let i = 1; i < tr.length; i++) assert.ok(tr[i][0] > tr[i - 1][0] && tr[i][1] > tr[i - 1][1]);
});
