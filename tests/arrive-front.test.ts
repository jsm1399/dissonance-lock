import test from "node:test";
import assert from "node:assert/strict";
import { march } from "../src/core/strata/index.js";
import { LAWFUL, arriveAtPoint, arriveNote, frontReach, frontShift, limitAtPoint, validateArrives } from "../src/core/laws/index.js";
import type { ArriveDef } from "../src/core/laws/index.js";
import { buildTree, decodeWorld, defaultWorld, encodeWorld, parseWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { addArrive, clearArrive, cycleArrive, cycleArriveFront, moveArriveFront, newLab, perceived, setArrive, FRONT_STEPS } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court, overLimit } from "../src/lab/court.js";
import { arriveKeepBroken, briefOf, keepOf } from "../src/lab/forge.js";
import { createObservatory } from "../src/lab/observatory.js";

const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b} (eps ${eps})`);
const root = (p: [number, number]) => ({ domain: "root", pos: p });

/** root speed 6, one deep well at (50,50) and one fast lane at (20,20); laws chosen per test */
const world = (arrive: ArriveDef | undefined, laws: Partial<typeof LAWFUL> = {}): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [
    { id: "w", parent: "root", origin: [50, 50], scale: 1, extent: 15, echoSpeed: 6, rate: 1, shearMin: 0.2, changes: [] },
    { id: "f", parent: "root", origin: [20, 20], scale: 1, extent: 10, echoSpeed: 6, rate: 3, shearMin: null, changes: [] },
  ],
  emitters: [
    { id: "e1", domain: "root", pos: [10, 50], period: 7, phase: 0, hue: 10 },
    { id: "e2", domain: "root", pos: [90, 20], period: 7.3, phase: 1.1, hue: 200 },
  ],
  ...(Object.keys(laws).length > 0 ? { laws: { ...LAWFUL, ...laws } } : {}),
  ...(arrive ? { arrive } : {}),
});

test("front core: delay is distance over speed, retarded edits, reach, validation, one change only", () => {
  const f = { x: 0, y: 0, speed: 5 };
  near(frontShift({ front: f }, [30, 40]), 10);
  near(frontShift({ front: f }, [0, 0, 12]), 2.4, 1e-12);       // hidden axes count in the distance
  assert.equal(frontShift({}, [30, 40]), 0);
  const a: ArriveDef = { t: 20, until: 50, time: "global", front: f };
  const at = arriveAtPoint([a], [30, 40])[0];
  assert.deepEqual([at.t, at.until, at.front], [30, 60, undefined]);
  near(frontReach({ front: f }), Math.hypot(100, 100) / 5);
  assert.equal(limitAtPoint(LAWFUL, [{ t: 20, limit: 2, front: f }], [30, 40], 25), undefined);
  assert.equal(limitAtPoint(LAWFUL, [{ t: 20, limit: 2, front: f }], [30, 40], 31), 2);
  assert.deepEqual(validateArrives([a], LAWFUL), []);
  for (const bad of [{ x: -1, y: 0, speed: 5 }, { x: 0, y: 101, speed: 5 }, { x: 0, y: 0, speed: 0.01 }, { x: 0, y: 0, speed: 5000 }, { x: NaN, y: 0, speed: 5 }]) {
    assert.ok(validateArrives([{ t: 20, time: "global", front: bad }], LAWFUL).length > 0, JSON.stringify(bad));
  }
  assert.ok(validateArrives([a, { t: 80, medium: "uniform" }], LAWFUL).some((m) => /stands alone/.test(m)), "a front takes no company");
  assert.match(arriveNote([a], 6), /front ×0\.83 from \(0,0\)/);
  assert.equal(arriveNote([{ t: 30, time: "global" }], 6), " · ARRIVE t30 TIME→GLOBAL", "no front: the v1.60 wording");
});

test("front links: round trip, old links unchanged, malformed fronts rejected", () => {
  const w = world({ t: 40, medium: "uniform", front: { x: 12.3456, y: 80, speed: 9 } });
  assert.deepEqual(validate(w), []);
  const back = decodeWorld(encodeWorld(w));
  assert.deepEqual(back?.arrive?.front, { x: 12.346, y: 80, speed: 9 });
  assert.ok(!JSON.stringify(decodeWorld(encodeWorld(world({ t: 40, medium: "uniform" }))) ?? {}).includes("front"), "a simultaneous world writes no front key");
  const old = JSON.stringify(world({ t: 40, medium: "uniform" }));
  assert.ok(parseWorld(old));
  const bad = JSON.parse(old) as { arrive: { front?: unknown } }; bad.arrive.front = { x: 5, y: 5 };
  assert.equal(parseWorld(bad), null);
  bad.arrive.front = "yes";
  assert.equal(parseWorld(bad), null);
  const extra = JSON.parse(JSON.stringify(w)) as { arrive: { front: Record<string, unknown> } }; extra.arrive.front.junk = 1;
  assert.deepEqual(Object.keys(parseWorld(extra)?.arrive?.front ?? {}).sort(), ["speed", "x", "y"]);
});

test("front tree: MEDIUM switches point by point, near points first; TIME switches domain by domain at the domain centre", () => {
  // medium front from (0,0) at speed 6 striking at t 30: the well centre (50,50) is 70.7 away -> changes at t 41.8
  const m = buildTree(world({ t: 30, medium: "uniform", front: { x: 0, y: 0, speed: 6 } }));
  const wc = [50, 50];
  near(m.speedAt(wc, 41.7), 6 * 0.2 * m.rateToRoot(m.get("w"), 41.7), 1e-9);  // still shear: the front has not arrived
  near(m.speedAt(wc, 41.9), 6, 1e-9);                                          // uniform: root speed
  const nearP = [5, 5];                                                       // 7 away: changed at 31.2, but nothing there to see
  assert.equal(m.uniformAt?.(31.0, nearP), false);
  assert.equal(m.uniformAt?.(31.5, nearP), true);
  assert.equal(m.uniformAt?.(31.5, [90, 90]), false, "the far corner has not changed yet");
  // TIME front: f (rate 3) centre (20,20) is 28.3 from the origin -> global (rate 1) from t 34.7; w stays rate 1
  const t = buildTree(world({ t: 30, time: "global", front: { x: 0, y: 0, speed: 6 } }));
  const f = t.get("f");
  near(t.rateToRoot(f, 34.0), 3); near(t.rateToRoot(f, 35.0), 1);
  // local time stays continuous across the switch
  near(t.toLocalTime("f", 34.7), 34.7 * 3, 1e-6);
  near(t.toLocalTime("f", 34.7 + 1e-9), 34.7 * 3 + 1e-9, 1e-6);
  const inst = buildTree(world({ t: 30, time: "global" }));
  near(inst.rateToRoot(inst.get("f"), 30.1), 1);
  assert.ok(t.rateToRoot(t.get("f"), 30.1) === 3, "with a front the simultaneous switch has not reached f yet");
});

test("front arrivals: before-everything is the old world, after-everything is the new world (exactly)", () => {
  const front = { x: 0, y: 0, speed: 3 }, reach = frontReach({ front });
  const fw = world({ t: 100, medium: "uniform", front });
  const base = world(undefined), uni = world(undefined, { medium: "uniform" });
  const tf = buildTree(fw), tb = buildTree(base), tu = buildTree(uni);
  for (const [from, to] of [[[10, 50], [90, 50]], [[5, 95], [95, 5]], [[30, 30], [70, 70]]] as [[number, number], [number, number]][]) {
    // arrives long before the front is struck
    near(march(tf, root(from), 0, root(to), { maxStep: 0.25 }).rootTime, march(tb, root(from), 0, root(to), { maxStep: 0.25 }).rootTime, 1e-9);
    // launched after the front has passed every point
    const t0 = 100 + reach + 1;
    near(march(tf, root(from), t0, root(to), { maxStep: 0.25 }).rootTime, march(tu, root(from), t0, root(to), { maxStep: 0.25 }).rootTime, 1e-9);
  }
});

test("front arrivals: a very fast front is the simultaneous change; a slow one differs on a chord through the well", () => {
  const simple = buildTree(world({ t: 20, medium: "uniform" }));
  const fast = buildTree(world({ t: 20, medium: "uniform", front: { x: 50, y: 50, speed: 1000 } }));
  const slow = buildTree(world({ t: 20, medium: "uniform", front: { x: 0, y: 0, speed: 1 } }));
  const from = root([10, 50]), to = root([90, 50]);
  const a = march(simple, from, 18, to, { maxStep: 0.25 }).rootTime;
  near(march(fast, from, 18, to, { maxStep: 0.25 }).rootTime, a, 0.1);
  assert.ok(Math.abs(march(slow, from, 18, to, { maxStep: 0.25 }).rootTime - a) > 1, "the slow front leaves the well slow for longer");
});

test("front: same-source pulses are never reordered (sweep: three change kinds, many fronts and chords)", () => {
  let seed = 5;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let checked = 0;
  for (const kind of [{ medium: "uniform" }, { time: "global" }, { time: "global", medium: "uniform" }] as Partial<ArriveDef>[]) for (let n = 0; n < 8; n++) {
    const w = world({ t: 15 + 20 * rnd(), ...kind, front: { x: rnd() * 100, y: rnd() * 100, speed: 6 * FRONT_STEPS[Math.floor(rnd() * 5)] } } as ArriveDef);
    const from = root([rnd() * 100, rnd() * 100]), to: [number, number] = [rnd() * 100, rnd() * 100];
    if (Math.hypot(from.pos[0] - to[0], from.pos[1] - to[1]) < 10) continue;
    const tree = buildTree(w);
    let prev = -Infinity;
    for (let t0 = 0; t0 <= 70; t0 += 1.5) {
      const x = march(tree, from, t0, root(to), { maxStep: 0.25 }).rootTime;
      assert.ok(x >= prev - 1e-3, `overtaking at launch ${t0}: ${x} < ${prev}`);
      prev = Math.max(prev, x); checked++;
    }
  }
  assert.ok(checked > 150);
});

test("front: it changes who is heard first at a probe (vs the simultaneous change and vs no change)", () => {
  // found by a sweep of probes, origins, speeds and times (95 of 1152 settings differ from both); this one is pinned
  const mk = (a?: ArriveDef): Lab => { const l = newLab(world(a)); l.probe = [20, 80]; l.t = 90; return l; };
  const order = (l: Lab) => perceived(l, 8).map((p) => `${p.emission.emitter}${p.emission.k}`).join(",");
  const front = order(mk({ t: 60, medium: "uniform", front: { x: 0, y: 0, speed: 6 } }));
  const simultaneous = order(mk({ t: 60, medium: "uniform" })), none = order(mk());
  assert.notEqual(front, simultaneous, "a spreading change is not a simultaneous one");
  assert.notEqual(front, none);
});

test("front lab ops: ARR·FRONT cycles, origin follows the probe, a front takes no company and goes with its change", () => {
  const lab = newLab(world(undefined));
  assert.match(cycleArriveFront(lab) ?? "", /press ARRIVE first/);
  lab.t = 40; lab.probe = [33.33, 66.66];
  assert.equal(setArrive(lab), null);
  const speeds: (number | undefined)[] = [];
  for (let i = 0; i < FRONT_STEPS.length + 1; i++) { assert.equal(cycleArriveFront(lab), null); speeds.push(lab.spec.arrive?.front?.speed); }
  assert.deepEqual(speeds, [...FRONT_STEPS.map((m) => 6 * m), undefined]);
  cycleArriveFront(lab);
  assert.deepEqual(lab.spec.arrive?.front, { x: 33.3, y: 66.7, speed: 3 });
  lab.probe = [80, 10]; assert.equal(moveArriveFront(lab), true);
  assert.deepEqual([lab.spec.arrive?.front?.x, lab.spec.arrive?.front?.y], [80, 10]);
  assert.match(addArrive(lab) ?? "", /front stands alone/);
  cycleArrive(lab, "medium");                                  // knobs keep the front
  assert.ok(lab.spec.arrive?.front);
  assert.deepEqual(validate(lab.spec), []);
  clearArrive(lab);
  assert.equal(lab.spec.arrive, undefined);
  assert.equal(moveArriveFront(lab), false);
  // several changes: no front
  const two = newLab({ ...world({ name: "ALPHA", t: 20, time: "global" }), arriveLater: [{ name: "BETA", t: 60, time: "local" }] });
  assert.match(cycleArriveFront(two) ?? "", /stands alone/);
});

test("front Court: MEDIUM refuses a front faster than the ceiling; the limit is judged per domain at its own time", () => {
  const f = (m: number) => ({ x: 50, y: 50, speed: 6 * m });
  const base = { limit: 1 } as Partial<typeof LAWFUL>;
  const okw = world({ t: 40, time: "global", front: f(1) }, base);
  okw.domains[1].rate = 1;                                    // no lane over the ×1 limit
  const j = court(newLab(okw)).findings.find((x) => x.id === "medium");
  assert.notEqual(j?.verdict, "violated", j?.line ?? "");
  assert.match(j?.line ?? "", /ARRIVE front ×1\.00 within the ceiling/);
  const badw = world({ t: 40, time: "global", front: f(2) }, base); badw.domains[1].rate = 1;
  const bad = court(newLab(badw)).findings.find((x) => x.id === "medium");
  assert.equal(bad?.verdict, "violated");
  assert.match(bad?.line ?? "", /ARRIVE front runs ×2\.00 of root: faster than the limit ×1/);
  // without a declared limit the ceiling is the fastest signal the world carries (lane f runs ×3)
  const free = court(newLab(world({ t: 40, medium: "uniform", front: f(4) }))).findings.find((x) => x.id === "medium");
  assert.equal(free?.verdict, "violated");
  assert.match(free?.line ?? "", /faster than any signal \(fastest ×3\.00\)/);
  // LIMIT edit with a front: lane f (×3) is over a ×2 limit only from the moment the front reaches it
  const lw = world({ t: 40, limit: 2, front: { x: 90, y: 90, speed: 6 } });
  const lab = newLab(lw);
  const o = overLimit(lab);
  assert.ok(o && o.id === "f", JSON.stringify(o));
  const delay = Math.hypot(90 - 20, 90 - 20) / 6;               // f's centre (20,20)
  assert.ok(o!.t >= 40 + delay - 1e-9 && o!.t <= 40 + delay + 20.001, `first over-limit sample ${o!.t} must be after the front arrives (${40 + delay})`);
  const inst = overLimit(newLab(world({ t: 40, limit: 2 })));
  assert.equal(inst?.t, 40, "the simultaneous change is over the limit at t 40");
});

test("front Court ORDER: the era tag is the probe's own, and the sweep still runs", () => {
  const w = world({ t: 40, medium: "uniform", front: { x: 0, y: 0, speed: 3 } });
  w.emitters.push({ id: "r1", domain: "root", pos: [50, 5], period: 7, phase: 0, hue: 90, relay: { from: "e1", delay: 0.5 } } as never);
  const lab = newLab(w);
  const f = court(lab).findings.find((x) => x.id === "order");
  assert.ok(f && /^(✓|△)/.test(f.line), f?.line ?? "");
  if (f!.verdict === "permits") assert.match(f!.line, /(pre|across|post)-ARRIVE/);
});

test("front Forge: the measured front stays (origin, may not slow below its floor, may not vanish or appear)", () => {
  const start = world({ t: 20, limit: 2, front: { x: 90, y: 90, speed: 12 } });
  const GOAL = { kind: "court" as const };
  const k = keepOf(start, GOAL);
  assert.equal(k.arrive?.frontMin, 6);
  const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = 60; return l; };
  assert.equal(arriveKeepBroken(labOf(start), k.arrive), null);
  const gone = clone(start); delete gone.arrive?.front;
  assert.match(arriveKeepBroken(labOf(gone), k.arrive) ?? "", /front was measured/);
  const moved = clone(start); (moved.arrive as ArriveDef).front = { x: 10, y: 10, speed: 12 };
  assert.match(arriveKeepBroken(labOf(moved), k.arrive) ?? "", /origin/);
  const crawl = clone(start); (crawl.arrive as ArriveDef).front = { x: 90, y: 90, speed: 3 };
  assert.match(arriveKeepBroken(labOf(crawl), k.arrive) ?? "", /no repair/);
  const slower = clone(start); (slower.arrive as ArriveDef).front = { x: 90, y: 90, speed: 6 };
  assert.equal(arriveKeepBroken(labOf(slower), k.arrive), null, "slowing to the floor is allowed");
  const plain = world({ t: 20, limit: 2 });
  const pk = keepOf(plain, GOAL);
  const added = clone(plain); (added.arrive as ArriveDef).front = { x: 50, y: 50, speed: 6 };
  assert.match(arriveKeepBroken(labOf(added), pk.arrive) ?? "", /a front is not a repair/);
  assert.match(briefOf(GOAL, k), /its front starts at \(90, 90\): that origin stays/);
});

test("front observatory: ARR·FRONT/ORIGIN appear with one change, +ARR hides under a front, the ring draws", () => {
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
  const lab = o.lab()!;
  assert.equal(find(/^ARR·FRONT/), undefined, "no front button before a change");
  lab.t = 50; frame();
  click(/^ARRIVE$/);
  assert.ok(find(/^ARR·FRONT$/) && find(/^\+ARR$/));
  assert.equal(find(/^ARR·ORIGIN$/), undefined);
  lab.probe = [20, 20];
  click(/^ARR·FRONT$/);
  assert.deepEqual(lab.spec.arrive?.front, { x: 20, y: 20, speed: 3 });
  assert.ok(find(/^ARR·FRONT·×0\.5$/) && find(/^ARR·ORIGIN$/));
  assert.equal(find(/^\+ARR$/), undefined, "a front stands alone");
  lab.t = 70; frame();
  assert.ok(find(/^Δ ARR t50$/), "the map labels the front's origin");
  lab.probe = [70, 70]; click(/^ARR·ORIGIN$/);
  assert.deepEqual([lab.spec.arrive?.front?.x, lab.spec.arrive?.front?.y], [70, 70]);
  for (let i = 0; i < 5; i++) click(/^ARR·FRONT/);              // x1 x2 x4 x8 OFF
  assert.equal(lab.spec.arrive?.front, undefined);
  assert.ok(find(/^\+ARR$/), "without a front company is allowed again");
  assert.deepEqual(validate(lab.spec), []);
});
