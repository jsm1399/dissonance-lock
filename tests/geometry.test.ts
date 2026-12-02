import test from "node:test";
import assert from "node:assert/strict";
import type { Laws } from "../src/core/laws/index.js";
import { LAWFUL } from "../src/core/laws/index.js";
import { court } from "../src/lab/court.js";
import { cycleBulk, cycleLaw, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { TRIALS } from "../src/lab/trials.js";
import { defaultWorld, lawsOf } from "../src/lab/world.js";

const set = (l: Lab, o: Partial<Laws>) => { l.spec.laws = { ...lawsOf(l.spec), ...o }; rebuild(l); };
const energy = (l: Lab) => { l.t = 40; return court(l).findings.find((f) => f.id === "energy")!; };
const trial = TRIALS.find((t) => t.id === "flatland")!;
const fresh = (): Lab => { const l = newLab(trial.world(1)); l.t = trial.t; return l; };

test("court ENERGY: a law space smaller than the world's axes is violated; flat worlds never are", () => {
  for (let dim = 2; dim <= 6; dim++) {
    const l = newLab(defaultWorld()); set(l, { dim });
    assert.equal(energy(l).verdict, "holds", `flat world at D${dim}`);
  }
  const l = newLab(defaultWorld());
  cycleBulk(l); // 3 axes: the lab raises DIM with the bulk
  assert.equal(lawsOf(l.spec).dim >= 3, true);
  assert.equal(energy(l).verdict, "holds", "the bulk switch keeps the world honest");
  set(l, { dim: 2 });
  const f = energy(l);
  assert.equal(f.verdict, "violated");
  assert.match(f.line, /DIM 2 holds only 2 axes; this world has 3/);
  set(l, { dim: 3 });
  assert.equal(energy(l).verdict, "holds");
  cycleBulk(l); // 4 axes
  set(l, { dim: 3 });
  assert.match(energy(l).line, /this world has 4/);
  set(l, { dim: 4 });
  assert.equal(energy(l).verdict, "holds");
});

test("flatland trial: DIM 4 to 6 pass, 2 and 3 fail, and every shortcut is refused", () => {
  assert.equal(TRIALS[18].id, "flatland");
  const l = fresh();
  assert.equal(trial.check(l).ok, false);
  assert.equal(court(l).clean, false);
  for (let dim = 2; dim <= 6; dim++) {
    const x = fresh(); set(x, { dim });
    assert.equal(trial.check(x).ok, dim >= 4, `dim ${dim}`);
  }
  const y = fresh(); cycleLaw(y, "dim"); cycleLaw(y, "dim");
  assert.equal(lawsOf(y.spec).dim, 4);
  assert.equal(trial.check(y).ok, true);
  const noBulk = fresh(); set(noBulk, { dim: 4 }); noBulk.spec.bulk2 = false; rebuild(noBulk);
  assert.equal(trial.check(noBulk).ok, false, "dropping an axis is not a repair");
  const flat = fresh(); set(flat, { dim: 4 }); const e = flat.spec.emitters.find((q) => q.id === "E")!; e.z = 0; e.w = 0; rebuild(flat);
  assert.equal(trial.check(flat).ok, false, "pulling E onto the plane is not a repair");
  const broken = fresh(); set(broken, { dim: 4, gauss: "runaway" });
  assert.equal(trial.check(broken).ok, false, "a wrong Gauss law still fails");
});

test("bulk trial worlds start honest: the court's ENERGY holds on Sightline, Heading and Common Address", () => {
  for (const id of ["sightline", "heading", "common"]) {
    const t = TRIALS.find((q) => q.id === id);
    if (!t) continue;
    const l = newLab(t.world(1));
    assert.equal(energy(l).verdict, "holds", id);
    assert.ok(lawsOf(l.spec).dim >= 3);
  }
  assert.equal(LAWFUL.dim, 2);
});
