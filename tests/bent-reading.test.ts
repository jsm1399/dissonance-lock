import test from "node:test";
import assert from "node:assert/strict";
import { newLab, auditEmitter, settleBent, routeOf, emissionsUpTo, cycleBulk, setEpoch } from "../src/lab/lab.js";
import { forkLab } from "../src/lab/fork.js";
import { diffEdits, effectsOf } from "../src/lab/effects.js";
import { auditLine } from "../src/lab/lines.js";
import { defaultWorld } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";

const world = (shear: number, path: "straight" | "bent" = "bent") => {
  const w = defaultWorld();
  w.laws = { ...LAWFUL, path, loss: 0.03, noise: 0.02 };
  w.domains = [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: shear, changes: [] }];
  w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
  return w;
};
const at = (shear: number, path: "straight" | "bent" = "bent") => {
  const l = newLab(world(shear, path));
  l.probe = [90, 50]; l.t = 60;
  settleBent(l);
  return l;
};

test("a detour is judged along the route: less well crossed, so clearer and less absorbed", () => {
  const bent = at(0.1), straight = at(0.1, "straight");
  const a = auditEmitter(bent)!.audit, b = auditEmitter(straight)!.audit;
  assert.ok(a.straight !== undefined && Math.abs(a.straight - 80) < 1e-6);
  assert.ok(a.r > 80 && a.r < 100, `route length ${a.r}`);
  assert.ok(a.fidelity > b.fidelity);
  assert.ok(a.absorbedTotal < b.absorbedTotal);
  assert.equal(a.verdict, "conserved");
  assert.match(auditLine("e1", a, false), /bent \d+ \(straight 80\)/);
  const route = routeOf(bent, emissionsUpTo(bent, 60, 1)[0])!;
  assert.ok(Math.abs(route.segments.reduce((s, q) => s + q.length, 0) - route.length) < 1e-6);
});

test("when the straight line is as fast, bent and straight read the same", () => {
  const a = auditEmitter(at(1))!.audit, b = auditEmitter(at(1, "straight"))!.audit;
  assert.equal(a.straight, undefined);
  assert.equal(a.intensity, b.intensity);
  assert.equal(a.fidelity, b.fidelity);
});

test("an unsolved route is read on the straight line and says so", () => {
  const l = newLab(world(0.1));
  l.probe = [90, 50]; l.t = 60;
  const a = auditEmitter(l)!.audit;
  assert.equal(a.solving, true);
  assert.match(auditLine("e1", a, false), /while the route solves/);
});

test("a law change mid-flight splits the bent route where the pulse had got to", () => {
  const l = at(0.1);
  l.t = 46;
  setEpoch(l);
  l.t = 59; // the pulse launched at 40 is still the latest
  settleBent(l);
  const a = auditEmitter(l)!.audit;
  assert.ok(a.epoch && a.epoch.rc > 0 && a.epoch.rc < a.r, JSON.stringify(a.epoch));
});

test("the ledger reads strength along the route, including reused flights", () => {
  const a = newLab(world(0.9)), b = newLab(world(0.1));
  a.probe = b.probe = [90, 50];
  const change = effectsOf(a, b).rows[0].change!;
  assert.ok(change.channels.strength !== undefined);
  assert.ok(Math.abs(change.b!.flux - auditEmitter(at(0.1))!.audit.intensity) < 1e-9);
});

test("ledger labels say when a mid-run change strikes and what it moves", () => {
  const a = newLab(defaultWorld()), b = forkLab(a);
  b.t = 60;
  setEpoch(b);
  assert.equal(diffEdits(a.spec, b.spec)[0].label, "law change at t 60 DIM 2→3");
  assert.match(diffEdits(b.spec, a.spec)[0].label, /removed$/);
  const fx = effectsOf(a, b);
  assert.ok(fx.rows.every((r) => r.change && r.change.t >= 60 && r.cause?.kind === "undo"));
});

test("ledger handles lifting the world into a hidden dimension", () => {
  const a = newLab(defaultWorld()), b = forkLab(a);
  cycleBulk(b);
  const fx = effectsOf(a, b);
  assert.equal(fx.edits.length, 1);
  assert.ok(fx.rows.every((r) => r.change && r.cause?.kind === "undo"));
});
