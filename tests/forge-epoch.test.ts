import test from "node:test";
import assert from "node:assert/strict";
import { FRONT_STEPS, clearEpoch, cycleEpoch, newLab, rebuild, resetLaws } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { asTrial, briefOf, checkGoal, decodeTrial, encodeTrial, epochKeepBroken, forge, keepOf } from "../src/lab/forge.js";
import { frontOf, frontWorld, seamOf, seamWorld } from "../src/lab/trials.js";
import { defaultWorld, lawsOf } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const GOAL = { kind: "court" as const };
const T = 60;
const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = T; return l; };

/** the intended Seam repair: JOIN ENERGY, THEN·GAUSS back to holds */
function repairSeam(w: WorldSpec): WorldSpec {
  const l = labOf(w);
  for (let i = 0; i < 3 && l.spec.epoch!.post.gauss !== "holds"; i++) cycleEpoch(l, "gauss");
  if (l.spec.epoch!.join !== "energy") cycleEpoch(l, "join");
  return l.spec;
}

test("forge epoch: a seam world seals as a court trial and the intended repair is the witness", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const w = seamWorld(seamOf(seed));
    const k = keepOf(w, GOAL);
    assert.ok(k.epoch, "the start world's change is derived into the keep");
    assert.equal(k.epoch?.dimBefore, seamOf(seed).a);
    assert.equal(k.epoch?.dimAfter, seamOf(seed).b);
    assert.equal(k.epoch?.front, undefined);
    const r = forge("", GOAL, T, w, repairSeam(w));
    assert.ok(r.ok, `seed ${seed}: ${r.ok ? "" : r.why}`);
  }
});

test("forge epoch: every way of deleting or bending the measured change is refused, by the check and by forge()", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = seamOf(seed), w = seamWorld(s), k = keepOf(w, GOAL);
    const shortcuts: [string, (l: Lab) => void][] = [
      ["remove the epoch", (l) => clearEpoch(l)],
      ["LAWFUL", (l) => resetLaws(l)],
      ["move the time", (l) => { l.spec.epoch!.t = s.t + 10; rebuild(l); }],
      ["post dim", (l) => { while (l.spec.epoch!.post.dim === s.b) cycleEpoch(l, "dim"); }],
      ["base dim", (l) => { l.spec.laws = { ...lawsOf(l.spec), dim: s.b }; rebuild(l); }],
      ["add a front", (l) => { l.spec.epoch!.front = { x: 50, y: 50, speed: 6 }; rebuild(l); }],
    ];
    for (const [name, f] of shortcuts) {
      const l = labOf(repairSeam(w));
      f(l);
      const chk = checkGoal(l, GOAL, k);
      assert.equal(chk.ok, false, `seed ${seed} shortcut ${name} must be refused (${chk.status})`);
      assert.ok(epochKeepBroken(l, k.epoch) !== null, `seed ${seed} ${name}: refused by the epoch keep`);
      const r = forge("", GOAL, T, w, l.spec);
      assert.equal(r.ok, false, `forge must not seal a solution that ${name}`);
    }
  }
});

test("forge epoch: without the keep, deleting the epoch WOULD pass the court (the keep is what refuses it)", () => {
  let cleaner = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const l = labOf(seamWorld(seamOf(seed)));
    clearEpoch(l);
    if (court(l).clean) cleaner++;
  }
  assert.ok(cleaner >= 20, `the bare court accepts the shortcut on ${cleaner}/30 seeds`);
});

test("forge epoch: a front world keeps its origin and may not crawl; the window is [root speed, ceiling]", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const f = frontOf(seed), w = frontWorld(f), k = keepOf(w, GOAL);
    assert.ok(k.epoch?.front && k.laws?.limit === f.limit);
    assert.equal(k.epoch?.front?.minSpeed, 6, "start is over the limit, so the floor is the root speed");
    assert.equal(checkGoal(labOf(w), GOAL, k).ok, false, "condemned at the start");
    for (const m of FRONT_STEPS) {
      const l = labOf(w);
      l.spec.epoch!.front!.speed = 6 * m;
      rebuild(l);
      const ok = checkGoal(l, GOAL, k).ok;
      assert.equal(ok, m >= 1 && m <= f.limit, `seed ${seed} ×${m} limit ×${f.limit}`);
    }
    const good = labOf(w);
    good.spec.epoch!.front!.speed = 6;
    rebuild(good);
    assert.ok(forge("", GOAL, T, w, good.spec).ok);
    for (const bad of [(l: Lab) => { delete l.spec.epoch!.front; rebuild(l); }, (l: Lab) => { l.spec.epoch!.front!.x += 5; rebuild(l); },
      (l: Lab) => { l.spec.laws = { ...lawsOf(l.spec), limit: 8 }; rebuild(l); }, (l: Lab) => clearEpoch(l)]) {
      const l = labOf(good.spec);
      bad(l);
      assert.equal(checkGoal(l, GOAL, k).ok, false);
      assert.equal(forge("", GOAL, T, w, l.spec).ok, false);
    }
  }
});

test("forge epoch: the link round-trips and the loaded trial refuses the same shortcuts", () => {
  const s = seamOf(7), w = seamWorld(s);
  const r = forge("Seam 7", GOAL, T, w, repairSeam(w));
  assert.ok(r.ok);
  if (!r.ok) return;
  const back = decodeTrial(encodeTrial(r.trial));
  assert.ok(back, "link decodes");
  const tr = asTrial(back!);
  assert.match(tr.brief, new RegExp(`D${s.a}→D${s.b} at t ${s.t}`));
  const lab = newLab(tr.world()); lab.t = tr.t;
  assert.equal(tr.check(lab).ok, false);
  clearEpoch(lab);
  assert.equal(tr.check(lab).ok, false, "deleting the change is refused on a loaded link");
  const good = newLab(tr.world()); good.t = tr.t;
  for (let i = 0; i < 3 && good.spec.epoch!.post.gauss !== "holds"; i++) cycleEpoch(good, "gauss");
  cycleEpoch(good, "join");
  assert.equal(tr.check(good).ok, true, tr.check(good).status);
});

test("forge epoch: worlds without a change are judged exactly as before", () => {
  const w = defaultWorld();
  assert.equal(keepOf(w, GOAL).epoch, undefined);
  assert.equal(keepOf(seamWorld(seamOf(3)), { kind: "passive" }).epoch, undefined, "only the court goal carries the keep");
  assert.doesNotMatch(briefOf(GOAL, keepOf(w, GOAL)), /measured change/);
  assert.match(briefOf(GOAL, keepOf(seamWorld(seamOf(3)), GOAL)), /measured change/);
  assert.match(briefOf(GOAL, keepOf(frontWorld(frontOf(3)), GOAL)), /its origin/);
  assert.equal(epochKeepBroken(newLab(w), undefined), null);
});
