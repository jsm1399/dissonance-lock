import test from "node:test";
import assert from "node:assert/strict";
import { newLab, arrivalAt, emissionsUpTo, rebuild, fieldOf } from "../src/lab/lab.js";
import { observer } from "../src/lab/fork.js";
import { effectsOf } from "../src/lab/effects.js";
import { defaultWorld } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";

const world = (shear: number) => {
  const w = defaultWorld();
  w.laws = { ...LAWFUL, path: "bent" };
  w.domains = [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: shear, changes: [] }];
  w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
  return w;
};

test("bent ledger: a deeper well delays the news and the route bends around it", () => {
  const a = newLab(world(0.9)), b = newLab(world(0.1));
  a.probe = b.probe = [90, 50];
  const fx = effectsOf(a, b), r = fx.rows[0];
  assert.ok(r.change && r.change.b && r.change.a);
  assert.ok(r.change.b.t > r.change.a.t);
  assert.ok(r.legsB[0].via && r.legsB[0].via.length > 2, "B route is drawn bent");
  assert.ok(r.legsB[0].via.some((q) => Math.abs(q[1] - 50) > 5), "detour leaves the chord");
  assert.match(r.path, /d1/);
});

test("bent ledger: reused flight times equal a full solve", () => {
  const b = newLab(world(0.1));
  b.probe = [90, 50];
  const at = observer(b, b, b.probe), fx = effectsOf(newLab(world(0.9)), b, b.probe);
  const last = emissionsUpTo(at, 100, 1)[0];
  fieldOf(at, last, true);
  const row = fx.rows[0];
  assert.ok(row.change?.b);
  assert.ok(Math.abs(arrivalAt(at, last) - last.launchRoot - (row.change.b.t - row.change.b.launch)) < 1e-6);
  rebuild(b);
});
