import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL } from "../src/core/laws/index.js";
import type { WorldSpec } from "../src/lab/world.js";
import { arrivalAt, emissionOf, emissionsUpTo, isBent, isProvisional, launchOf, newLab, pumpFields } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";

/** S (10,50) pulses every 7 s; a deep well sits on the chord to R (90,50), which relays 1 s after hearing; R2 (90,10) relays R. */
const world = (path: "straight" | "bent", wells = true, fb = false): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: wells ? [{ id: "w", parent: "root", origin: [50, 50], scale: 1, extent: 15, echoSpeed: 6, rate: 1, shearMin: 0.2, changes: [] }] : [],
  emitters: [
    { id: "S", domain: "root", pos: [10, 50], period: 7, phase: 0, hue: 10, ...(fb ? { fb: { from: "R", delay: 2, gain: 0.5 } } : {}) },
    { id: "R", domain: "root", pos: [90, 50], period: 7, phase: 0, hue: 60, relay: { from: "S", delay: 1 } },
    { id: "R2", domain: "root", pos: [90, 10], period: 7, phase: 0, hue: 120, relay: { from: "R", delay: 1 } },
  ],
  laws: { ...LAWFUL, path },
});
const solve = (lab: Lab): void => { let g = 0; while (pumpFields(lab, 1e6) > 0 && g++ < 10) { /* solve everything */ } };
const exact = (spec: WorldSpec): Lab => { const l = newLab(spec); l.exact = true; return l; };

test("bent relay: R launches earlier than on the chord because S's pulse goes round the well", () => {
  const chord = launchOf(newLab(world("straight")), "R", 2)!.launchRoot;
  const bent = launchOf(exact(world("bent")), "R", 2)!.launchRoot;
  assert.ok(bent < chord - 1, `bent ${bent.toFixed(2)} should beat chord ${chord.toFixed(2)}`);
  // and never beats the open-medium light line: S->R is 80 long at speed 6, +1 s delay, after S's own launch at 14
  assert.ok(bent >= 14 + 80 / 6 + 1 - 0.3, `bent ${bent.toFixed(2)} below the light line`);
});

test("bent relay: the interactive lab answers on the chord first (never stalls), then converges to the exact launch", () => {
  const lab = newLab(world("bent"));
  assert.ok(isBent(lab));
  const chord = launchOf(newLab(world("straight")), "R", 2)!.launchRoot;
  assert.equal(launchOf(lab, "R", 2)!.launchRoot, chord, "provisional answer is the chord");
  assert.ok(isProvisional(lab, "R", 2));
  assert.equal(lab.launches.has("R|2"), false, "provisional launches are never cached");
  lab.t = 40;
  const before = arrivalAt(lab, emissionOf(lab, lab.spec.emitters[1], 2)!); // caches derived from the provisional launch
  solve(lab);
  const ex = exact(world("bent"));
  ex.t = 40;
  assert.equal(isProvisional(lab, "R", 2), false);
  near(launchOf(lab, "R", 2)!.launchRoot, launchOf(ex, "R", 2)!.launchRoot);
  solve(ex);
  const em = emissionOf(lab, lab.spec.emitters[1], 2)!;
  const after = arrivalAt(lab, em);
  assert.ok(after < before - 0.5, "the stale arrival was dropped and recomputed from the earlier launch");
  near(after, arrivalAt(ex, emissionOf(ex, ex.spec.emitters[1], 2)!), 1e-6);
});

test("bent relay: a chain settles upstream first and converges to the exact launches", () => {
  const lab = newLab(world("bent")), ex = exact(world("bent"));
  lab.t = ex.t = 60;
  // a tiny budget forces many pumps: each must make progress, never solve a downstream field against a stale launch
  let guard = 0;
  while (pumpFields(lab, 0) > 0 && guard++ < 200) { /* one field at most per call */ }
  assert.ok(guard < 200);
  for (const id of ["R", "R2"]) for (const k of [2, 3, 4]) {
    near(launchOf(lab, id, k)!.launchRoot, launchOf(ex, id, k)!.launchRoot);
    assert.equal(isProvisional(lab, id, k), false, `${id}|${k}`);
  }
  const a = emissionsUpTo(lab, 60, 3).map((e) => `${e.emitter}${e.k}@${e.launchRoot.toFixed(3)}`).sort();
  const b = emissionsUpTo(ex, 60, 3).map((e) => `${e.emitter}${e.k}@${e.launchRoot.toFixed(3)}`).sort();
  assert.deepEqual(a, b);
});

test("bent relay: no domains means no detours, so launches are the chord's and never provisional", () => {
  const lab = newLab(world("bent", false));
  const flat = newLab(world("straight", false));
  assert.equal(launchOf(lab, "R2", 3)!.launchRoot, launchOf(flat, "R2", 3)!.launchRoot);
  assert.equal(isProvisional(lab, "R2", 3), false);
  assert.equal(lab.launches.has("R2|3"), true);
});

test("bent relay: a world with feedback keeps straight relay launches (its cascade seeds every pulse)", () => {
  const lab = newLab(world("bent", true, true));
  const flat = newLab(world("straight", true, true));
  assert.equal(launchOf(lab, "R", 2)!.launchRoot, launchOf(flat, "R", 2)!.launchRoot);
  assert.equal(isProvisional(lab, "R", 2), false);
});

test("bent relay: Court ORDER judges bent launches and bent hearing together, and says so", () => {
  const lab = newLab(world("bent"));
  const f = court(lab).findings.find((x) => x.id === "order")!;
  assert.ok(f.line.endsWith("bent paths"), f.line);
  assert.equal(lab.launches.size, 0, "the Court works on a scratch lab and leaves the live one untouched");
  assert.equal(f.verdict, "holds", "S's pulse goes round the well, so every cause is first");
});

function near(a: number, b: number, eps = 1e-9): void { assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`); }
