import test from "node:test";
import assert from "node:assert/strict";
import { arrivalAt, cycleBulk, cycleSlide, emissionsUpTo, emitterPos, newLab, rebuild, slide, triangulate } from "../src/lab/lab.js";
import { decodeWorld, encodeWorld, parseWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b} (eps ${eps})`);
const world = (e: Partial<WorldSpec["emitters"][0]> = {}, rootSpeed = 6): WorldSpec => ({
  v: 1, rootSpeed, domains: [],
  emitters: [{ id: "e1", domain: "root", pos: [40, 60], period: 4, phase: 0, hue: 10, ...e }],
});
const bulk = (w: WorldSpec, axes = 1) => { const l = newLab(w); for (let i = 0; i < axes; i++) cycleBulk(l); return l; };

test("slide: each pulse leaves from where the source was when it fired", () => {
  const l = bulk(world({ z: -10, vz: 1 }));
  l.probe = [40, 60];
  for (const em of emissionsUpTo(l, 30, 4)) {
    near(em.pos[2], -10 + em.launchLocal, 1e-12);
    near(arrivalAt(l, em) - em.launchRoot, Math.abs(em.pos[2]) / 6, 1e-6); // straight above/below the probe
  }
  near(emitterPos(l, l.spec.emitters[0], 10)[2], 0);
  near(emitterPos(l, l.spec.emitters[0], 1000)[2], 200); // parks at the brane edge
});

test("slide: links keep it; bad slides are refused", () => {
  const w = bulk(world({ z: 5, vz: -1.5 })).spec;
  assert.deepEqual(validate(w), []);
  const back = decodeWorld(encodeWorld(w));
  assert.equal(back?.emitters[0].vz, -1.5);
  const bad = (f: (x: WorldSpec) => void, bulkAxes = 1) => { const c = JSON.parse(JSON.stringify(bulk(world(), bulkAxes).spec)) as WorldSpec; f(c); return parseWorld(c) === null; };
  assert.ok(bad((c) => { c.emitters[0].vz = 9; }), "too fast");
  assert.ok(bad((c) => { c.emitters[0].vz = 0; }), "a zero slide is absent, not stored");
  assert.ok(bad((c) => { c.emitters[0].vw = 1; }), "w needs the second axis");
  assert.ok(bad((c) => { delete c.bulk; c.emitters[0].vz = 1; }), "flat worlds cannot slide");
  assert.ok(bad((c) => { c.emitters.push({ id: "e2", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 1, relay: { from: "e1", delay: 1 } }); c.emitters[1].vz = 1; }), "relays stay put");
  assert.ok(bad((c) => { c.emitters.push({ id: "e2", domain: "root", pos: [10, 10], period: 4, phase: 0, hue: 1, fb: { from: "e1", delay: 1, gain: 0.5 } }); c.emitters[0].vz = 1; }), "loop sources stay put");
});

test("slide: the lab steps and cycles it; flat worlds and relays refuse", () => {
  const flat = newLab(world());
  assert.equal(slide(flat, { kind: "emitter", id: "e1" }, "z", 1), false);
  assert.equal(cycleSlide(flat, { kind: "emitter", id: "e1" }), null);
  const l = bulk(world());
  const sel = { kind: "emitter" as const, id: "e1" };
  assert.ok(slide(l, sel, "z", 1));
  assert.equal(l.spec.emitters[0].vz, 0.5);
  assert.ok(slide(l, sel, "z", -1));
  assert.equal(l.spec.emitters[0].vz, undefined, "back to zero removes it");
  assert.deepEqual([1, 2, 3, 4, 5].map(() => cycleSlide(l, sel)), [1, 2, -1, -2, 0]);
  assert.equal(slide(l, sel, "w", 1), false, "no second axis yet");
  for (let i = 0; i < 30; i++) slide(l, sel, "z", 1);
  assert.equal(l.spec.emitters[0].vz, 3);
  assert.deepEqual(validate(l.spec), []);
});

test("TRI reads the hidden velocity, signed, even through the plane the plane array cannot see through", () => {
  const l = bulk(world({ z: -18, vz: 1 }));
  l.probe = [50, 50];
  let hit: ReturnType<typeof triangulate> = null;
  for (let t = 20; t < 80 && !(hit && hit.k === 5); t += 0.5) { l.t = t; hit = triangulate(l, "e1"); }
  assert.ok(hit && hit.k === 5 && hit.drift, "pair (k5, k4) straddles the plane: z -2 then +2");
  assert.equal(hit.verdict, "flat");
  near(hit.drift.vz, 1, 1e-4);
  near(hit.drift.truthZ, 1, 1e-9);
  assert.ok(hit.drift.errV < 1e-4);
  near(hit.drift.plane, 0, 1e-4); // |z| is 2 both times: the unlifted array sees a source standing still
  near(hit.drift.planeTrue, 0, 1e-9);
  assert.ok(hit.lift && Math.abs(hit.lift.z - 2) < 1e-4);
});

test("TRI: a source outrunning its own signal is still read (and flagged by the line), a still source has no drift", () => {
  const fast = bulk(world({ z: 0, vz: 3 }, 2));
  fast.probe = [50, 50];
  let r = null as ReturnType<typeof triangulate>;
  for (let t = 30; t < 90 && !r?.drift; t += 0.5) { fast.t = t; r = triangulate(fast, "e1"); }
  assert.ok(r && r.drift);
  near(r.drift.vz, 3, 1e-3);
  assert.ok(Math.abs(r.drift.vz) / fast.spec.rootSpeed >= 1);
  const still = bulk(world({ z: 8 }));
  still.probe = [50, 50];
  let s = null as ReturnType<typeof triangulate>;
  for (let t = 30; t < 60 && !s; t += 0.5) { still.t = t; s = triangulate(still, "e1"); }
  assert.ok(s && s.drift === null);
});

test("TRI in 4D: a slide along w alone is read on w", () => {
  const l = bulk(world({ z: 6, w: -12, vw: 1 }), 2);
  l.probe = [50, 50];
  let r = null as ReturnType<typeof triangulate>;
  for (let t = 30; t < 90 && !r?.drift; t += 0.5) { l.t = t; r = triangulate(l, "e1"); }
  assert.ok(r && r.drift && r.drift.vw !== undefined);
  near(r.drift.vz, 0, 1e-4);
  near(r.drift.vw, 1, 1e-4);
});

test("rebuild keeps sliding emitters consistent", () => {
  const l = bulk(world({ z: 3, vz: 2 }));
  rebuild(l);
  assert.deepEqual(validate(l.spec), []);
});
