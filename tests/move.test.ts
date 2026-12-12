import test from "node:test";
import assert from "node:assert/strict";
import { arrivalAt, cycleTravel, dopplerOf, emissionsUpTo, emitterPos, moveSel, moveSpeed, newLab, parkTime, perceived, rebuild, travel, triangulate } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { decodeWorld, encodeWorld, parseWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";
import { countInversions } from "../src/core/strata/index.js";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b} (eps ${eps})`);
const world = (e: Partial<WorldSpec["emitters"][0]> = {}, rootSpeed = 6): WorldSpec => ({
  v: 1, rootSpeed, domains: [],
  emitters: [{ id: "e1", domain: "root", pos: [5, 50], period: 1, phase: 0, hue: 10, ...e }],
});
/** the order the probe hears pulses 1..n, as inversions against the order they left */
const inversions = (l: ReturnType<typeof newLab>) => countInversions(
  perceived(l, 14).filter((p) => p.emission.emitter === "e1").map((p) => ({ emitRoot: p.emission.launchRoot, perceivedAt: p.arrival })), 0.25);

test("move: each pulse leaves from where the source was when it fired, and the source parks at the edge", () => {
  const l = newLab(world({ vx: 3, period: 2 }));
  for (const em of emissionsUpTo(l, 20, 4)) near(em.pos[0], 5 + 3 * em.launchLocal, 1e-12);
  const e = l.spec.emitters[0];
  near(parkTime(l.spec, e), 95 / 3);
  near(emitterPos(l, e, 1000)[0], 100);
  near(emitterPos(l, e, -5)[0], 5);
  l.t = 10;
  near(emitterPos(l, e)[0], 35);
  near(moveSpeed(l, e), 3);
});

test("move: velocity is domain-local, so a fast clock carries the source faster in root time", () => {
  const w: WorldSpec = {
    v: 1, rootSpeed: 6,
    domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 40, echoSpeed: 6, rate: 2, shearMin: null, changes: [] }],
    emitters: [{ id: "e1", domain: "d1", pos: [-10, 0], period: 4, phase: 0, hue: 10, vx: 1 }],
  };
  assert.deepEqual(validate(w), []);
  const l = newLab(w);
  l.t = 5; // local time 10
  near(emitterPos(l, w.emitters[0])[0], 0, 1e-9);
  near(moveSpeed(l, w.emitters[0]), 2, 1e-9);
  near(emitterPos(l, w.emitters[0], 100)[0], 40 / Math.SQRT2, 1e-9); // the inscribed square of its disc
});

test("move: a slower-than-signal source is heard at period x(1 - v/c), pitch up when closing, down when receding", () => {
  const l = newLab(world({ vx: 3, period: 2 }));
  l.probe = [95, 50];
  l.t = 20;
  const d = dopplerOf(l, "e1");
  assert.ok(d);
  near(d.ratio, 0.5, 1e-6);
  near(d.pitch as number, 2, 1e-5);
  assert.equal(d.boom, false);
  assert.equal(d.mach, null);
  near(d.speed, 0.5, 1e-9);
  assert.equal(inversions(l), 0);
  moveSel(l, { kind: "probe", id: "probe" }, [0, 50]); // behind it
  near(dopplerOf(l, "e1")?.ratio as number, 1.5, 1e-6);
});

test("move: a source faster than its signal booms: a probe ahead hears later pulses first", () => {
  const l = newLab(world({ vx: 12 }));
  l.probe = [95, 50];
  l.t = 12;
  const d = dopplerOf(l, "e1");
  assert.ok(d && d.boom);
  near(d.ratio, -1, 1e-6);
  assert.equal(d.pitch, null);
  near(d.speed, 2, 1e-9);
  near(d.mach as number, Math.PI / 6, 1e-9);
  assert.ok(inversions(l) >= 10, `inversions ${inversions(l)}`);
  moveSel(l, { kind: "probe", id: "probe" }, [0, 50]); // the same pulses heard from behind: stretched, in order
  l.t = 14;
  near(dopplerOf(l, "e1")?.ratio as number, 3, 1e-6);
  assert.equal(inversions(l), 0);
});

test("move: pinned finding, the boom zone is the cone of half-angle acos(c/v) about the heading (60 degrees at 2c)", () => {
  const l = newLab(world({ vx: 12 }));
  const gap = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    moveSel(l, { kind: "probe", id: "probe" }, [35 + 40 * Math.cos(a), 50 + 40 * Math.sin(a)]);
    const ems = emissionsUpTo(l, 20, 20).filter((m) => m.emitter === "e1");
    const k2 = ems.find((m) => m.k === 2) as typeof ems[0], k3 = ems.find((m) => m.k === 3) as typeof ems[0];
    return (arrivalAt(l, k3) - arrivalAt(l, k2)) / (k3.launchRoot - k2.launchRoot);
  };
  assert.ok(gap(0) < 0 && gap(40) < 0, "inside the zone: reversed");
  assert.ok(gap(80) > 0 && gap(120) > 0, "outside: in order");
  // and the sign flips at the boundary angle
  assert.ok(gap(50) < 0 && gap(70) > 0);
});

test("move: the array reads the source's in-plane velocity from two consecutive fixes", () => {
  const l = newLab(world({ vx: 3, vy: -1, pos: [20, 80], period: 2 }));
  l.probe = [50, 50];
  l.t = 20;
  const tri = triangulate(l, "e1");
  assert.ok(tri && tri.track && tri.verdict === "flat");
  near(tri.track.truthX, 3, 1e-9);
  near(tri.track.truthY, -1, 1e-9);
  assert.ok(tri.track.errV < 0.01, `errV ${tri.track.errV}`);
  assert.equal(triangulate(newLab(world({ period: 2 })), "e1") === null || triangulate(newLab(world({ period: 2 })), "e1")?.track === null, true);
});

test("move: Court holds a travelling source to the LIMIT, and notes one that outruns every signal", () => {
  const med = (w: WorldSpec) => { const l = newLab(w); return court(l).findings.find((f) => f.id === "medium"); };
  const lim = (vx: number): WorldSpec => ({ ...world({ vx }), laws: { ...LAWFUL, limit: 1 } });
  assert.equal(med(lim(12))?.verdict, "violated");
  assert.match(med(lim(12))?.line ?? "", /source e1 travels ×2\.00 of root: over the limit ×1/);
  assert.notEqual(med(lim(3))?.verdict, "violated");
  const free = med(world({ vx: 12 }));
  assert.equal(free?.verdict, "holds");
  assert.match(free?.line ?? "", /e1 outruns every signal \(×2\.00\)/);
  assert.doesNotMatch(med(world())?.line ?? "", /travels|outruns/);
});

test("move: links keep it; bad travel is refused", () => {
  const w = newLab(world({ vx: 3, vy: -4.5 })).spec;
  assert.deepEqual(validate(w), []);
  const back = decodeWorld(encodeWorld(w));
  assert.equal(back?.emitters[0].vx, 3);
  assert.equal(back?.emitters[0].vy, -4.5);
  assert.ok(!encodeWorld(world()).includes("vx"), "a still world writes no travel keys");
  const bad = (f: (x: WorldSpec) => void) => { const c = JSON.parse(JSON.stringify(world())) as WorldSpec; f(c); return parseWorld(c) === null; };
  assert.ok(bad((c) => { c.emitters[0].vx = 0; }), "a zero travel is absent, not stored");
  assert.ok(bad((c) => { c.emitters[0].vx = 13; }));
  assert.ok(bad((c) => { c.emitters[0].vx = 9; c.emitters[0].vy = 9; }), "combined speed counts");
  assert.ok(bad((c) => { c.emitters[0].vy = NaN; }));
  assert.ok(bad((c) => { c.emitters.push({ id: "e2", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 1, relay: { from: "e1", delay: 1 } }); c.emitters[1].vx = 1; }), "relays stay put");
  assert.ok(bad((c) => { c.emitters.push({ id: "e2", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 1, fb: { from: "e1", delay: 1, gain: 0.5 } }); c.emitters[0].vx = 1; }), "loop sources stay put");
});

test("move: the lab steps, cycles and drags it; relays refuse", () => {
  const l = newLab(world());
  const sel = { kind: "emitter" as const, id: "e1" };
  assert.ok(travel(l, sel, "x", 1));
  assert.equal(l.spec.emitters[0].vx, 1);
  for (let i = 0; i < 30; i++) travel(l, sel, "x", 1);
  assert.ok(Math.abs(l.spec.emitters[0].vx as number) <= 12);
  travel(l, sel, "y", 12);
  assert.ok(Math.hypot(l.spec.emitters[0].vx ?? 0, l.spec.emitters[0].vy ?? 0) <= 12 + 1e-9);
  assert.deepEqual(validate(l.spec), []);
  const l2 = newLab(world());
  const seen: string[] = [];
  for (let i = 0; i < 7; i++) { const nv = cycleTravel(l2, sel); seen.push(JSON.stringify(nv)); }
  assert.equal(seen[6], "[0,0]");
  assert.equal(l2.spec.emitters[0].vx, undefined);
  // dragging a moving source drops it where it is NOW
  const l3 = newLab(world({ vx: 3, pos: [20, 50] }));
  l3.t = 10;
  moveSel(l3, sel, [60, 60]);
  near(emitterPos(l3, l3.spec.emitters[0])[0], 60, 1e-9);
  near(emitterPos(l3, l3.spec.emitters[0])[1], 60, 1e-9);
  assert.deepEqual(validate(l3.spec), []);
  const l4 = newLab({ ...world(), emitters: [...world().emitters, { id: "e2", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 1, relay: { from: "e1", delay: 1 } }] });
  assert.equal(travel(l4, { kind: "emitter", id: "e2" }, "x", 1), false);
  assert.equal(cycleTravel(l4, { kind: "emitter", id: "e2" }), null);
  rebuild(l4);
});
