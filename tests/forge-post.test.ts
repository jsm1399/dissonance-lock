import test from "node:test";
import assert from "node:assert/strict";
import { clearEpoch, cycleEpoch, newLab, rebuild, setEpoch } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { briefOf, checkGoal, decodeTrial, encodeTrial, epochKeepBroken, forge, keepOf } from "../src/lab/forge.js";
import { defaultWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const GOAL = { kind: "court" as const };
const T = 60;
const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = T; return l; };
const turn = (l: Lab, k: Parameters<typeof cycleEpoch>[1], n: number): void => { for (let i = 0; i < n; i++) cycleEpoch(l, k); };

/** default world + an energy-joined D2->D3 change; `dress` sets the faulty new regime */
function world(dress: (l: Lab) => void): WorldSpec {
  const l = newLab(defaultWorld());
  l.t = T;
  setEpoch(l);
  cycleEpoch(l, "join");
  dress(l);
  return l.spec;
}
// loss 0.1 (steps 0, .01, .03, .1) with ABSORB 1.5 (steps .5, 1.5): non-additive absorption after the change
const cold = (): WorldSpec => world((l) => { turn(l, "loss", 3); turn(l, "lossPow", 2); });
// noise 0.06 with FADE 2 (steps .5, 1.5, 2): the channel gains fidelity by being cut, in the new regime only
const hushed = (): WorldSpec => world((l) => { turn(l, "noise", 2); turn(l, "noisePow", 3); });
// a measured post flux r^-3 in a D3 regime that only balances r^-2
const steep = (): WorldSpec => world((l) => { turn(l, "spread", 6); });

test("forge post keep: derived from the start world, only for measured non-additive or explicit laws", () => {
  const kc = keepOf(cold(), GOAL).epoch?.post;
  assert.deepEqual(kc, { loss: 0.1 });
  const kh = keepOf(hushed(), GOAL).epoch?.post;
  assert.equal(kh?.noise, 0.06);
  assert.equal(kh?.wells, 1);
  assert.deepEqual(keepOf(steep(), GOAL).epoch?.post, { spread: 3 });
  // an ordinary change (linear laws, no explicit spread) measures nothing of the new regime
  const plain = world(() => undefined);
  assert.equal(keepOf(plain, GOAL).epoch?.post, undefined);
  // linear absorption is additive: a start with loss only has nothing to keep either
  assert.equal(keepOf(world((l) => turn(l, "loss", 3)), GOAL).epoch?.post, undefined);
});

test("forge post keep: each faulty start is condemned, and the honest repair (the law, not the number) seals", () => {
  const cases: [string, WorldSpec, (l: Lab) => void][] = [
    ["absorb", cold(), (l) => turn(l, "lossPow", 2)],      // 1.5 -> 2 -> LINEAR
    ["fade", hushed(), (l) => turn(l, "noisePow", 1)],      // 2 -> LINEAR
  ];
  for (const [name, w, fix] of cases) {
    assert.equal(court(labOf(w)).clean, false, `${name}: condemned at the start`);
    const l = labOf(w);
    fix(l);
    assert.equal(court(l).clean, true, `${name}: repaired world is clean`);
    const r = forge(name, GOAL, T, w, l.spec);
    assert.ok(r.ok, `${name}: ${r.ok ? "" : r.why}`);
    if (r.ok) {
      const back = decodeTrial(encodeTrial(r.trial));
      assert.ok(back, `${name}: link round-trips`);
      const t = labOf(back!.world);
      assert.equal(checkGoal(t, GOAL, keepOf(back!.world, GOAL)).ok, false, `${name}: loaded trial still condemned`);
    }
  }
});

test("forge post keep: lowering the measured number is no repair (it passes the bare court, the keep refuses it)", () => {
  const shortcuts: [string, WorldSpec, (l: Lab) => void][] = [
    ["post loss to 0", cold(), (l) => turn(l, "loss", 1)],
    ["post noise to 0", hushed(), (l) => turn(l, "noise", 1)],
    ["unshear the well", hushed(), (l) => { for (const d of l.spec.domains) d.shearMin = null; rebuild(l); }],
    ["drop the post spread", steep(), (l) => turn(l, "spread", 3)],
    ["move the post spread", steep(), (l) => turn(l, "spread", 1)],
  ];
  for (const [name, w, f] of shortcuts) {
    const k = keepOf(w, GOAL);
    const l = labOf(w);
    f(l);
    if (name.startsWith("post") || name.startsWith("unshear") || name.startsWith("drop")) {
      assert.equal(court(l).clean, true, `${name}: the bare court would accept it`);
    }
    assert.ok(epochKeepBroken(l, k.epoch) !== null, `${name}: refused by the keep`);
    assert.equal(checkGoal(l, GOAL, k).ok, false, `${name}: refused by the check`);
    assert.equal(forge(name, GOAL, T, w, l.spec).ok, false, `${name}: forge must not seal it`);
  }
});

test("forge post keep: a measured steep flux cannot be repaired away, so such a start is refused honestly", () => {
  const w = steep();
  assert.equal(court(labOf(w)).clean, false);
  // no setting of the free knobs (join, gauss, loss/noise up, absorb/fade) satisfies both the court and the keep
  const k = keepOf(w, GOAL);
  let passes = 0;
  for (let j = 0; j < 2; j++) for (let g = 0; g < 3; g++) for (let a = 0; a < 5; a++) for (let f = 0; f < 5; f++) {
    const l = labOf(w);
    turn(l, "join", j); turn(l, "gauss", g); turn(l, "lossPow", a); turn(l, "noisePow", f);
    if (checkGoal(l, GOAL, k).ok) passes++;
  }
  assert.equal(passes, 0);
});

test("forge post keep: the brief says so, and worlds without a measured new regime keep the old brief", () => {
  assert.match(briefOf(GOAL, keepOf(cold(), GOAL)), /measured of the new regime stays/);
  assert.doesNotMatch(briefOf(GOAL, keepOf(world(() => undefined), GOAL)), /new regime/);
  const l = labOf(cold());
  clearEpoch(l);
  assert.ok(epochKeepBroken(l, keepOf(cold(), GOAL).epoch)?.includes("measured"));
});
