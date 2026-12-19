import test from "node:test";
import assert from "node:assert/strict";
import { newLab, setArrive, strikesOf, emissionsUpTo } from "../src/lab/lab.js";
import { forkLab } from "../src/lab/fork.js";
import { effectsOf, strikeText } from "../src/lab/effects.js";
import { defaultWorld, validate } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";
import type { WorldSpec } from "../src/lab/world.js";

/** one source, open plane, signal speed 6: a pulse launched at 40 flies 80 units in 13.33 s and is at 36 units at t 46 */
const plain = (): WorldSpec => {
  const w = defaultWorld();
  w.domains = [];
  w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
  return w;
};
const withDomain = (): WorldSpec => {
  const w = plain();
  w.domains = [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 15, echoSpeed: 6, rate: 3, shearMin: null, changes: [] }];
  return w;
};
const labOf = (w: WorldSpec) => { const l = newLab(w); l.probe = [90, 50]; return l; };
const pulse = (l: ReturnType<typeof labOf>, t: number) => emissionsUpTo(l, t, 1)[0];

test("an ARRIVE edit that strikes mid-flight is located on the pulse's path", () => {
  const a = newLab(plain()), b = forkLab(a);
  a.probe = b.probe = [90, 50];
  b.t = 46;
  assert.equal(setArrive(b), null);
  const row = effectsOf(a, b).rows[0];
  assert.equal(row.strikes.length, 1);
  const k = row.strikes[0].list[0];
  assert.equal(k.state, "flying");
  assert.equal(k.what, "the arrival change");
  assert.ok(Math.abs(k.s - 36) < 0.6 && Math.abs(k.of - 80) < 1e-6, `${k.s} of ${k.of}`);
  assert.ok(Math.abs(k.at[0] - 46) < 0.6 && Math.abs(k.at[1] - 50) < 1e-6);
  assert.match(row.path, /pulse from t 40\.0 was 3[56] of 80 units along the path when the arrival change struck at t 46/);
});

test("the undo of an ARRIVE edit is a second mark, worded as an undo", () => {
  const w = plain();
  w.arrive = { t: 46, time: "global", until: 52 };
  const l = labOf(w);
  const list = strikesOf(l, l.spec.emitters[0], pulse(l, 47));
  assert.equal(list.length, 2);
  assert.equal(list[0].undo, undefined);
  assert.equal(list[1].undo, true);
  assert.ok(Math.abs(list[0].s - 36) < 0.6 && Math.abs(list[1].s - 72) < 0.6, `${list[0].s}, ${list[1].s}`);
  const text = strikeText([{ world: "B", launch: 40, list }]);
  assert.match(text, /when the arrival change struck at t 46/);
  assert.match(text, /when the arrival change was undone at t 52/);
});

test("several ARRIVE edits are told apart by their designations, in time order", () => {
  const w = plain();
  w.arrive = { name: "ALPHA", t: 42, time: "global", until: 44 };
  w.arriveLater = [{ name: "BETA", t: 50, time: "global" }];
  assert.deepEqual(validate(w), []);
  const l = labOf(w);
  const list = strikesOf(l, l.spec.emitters[0], pulse(l, 47));
  assert.deepEqual(list.map((k) => [k.what, !!k.undo]), [["ALPHA", false], ["ALPHA", true], ["BETA", false]]);
  assert.ok(list[0].s < list[1].s && list[1].s < list[2].s);
  const text = strikeText([{ world: "B", launch: 40, list }]);
  assert.match(text, /ALPHA struck at t 42/);
  assert.match(text, /ALPHA was undone at t 44/);
});

test("a pulse launched after, or delivered before, an ARRIVE edit says so", () => {
  const w = plain();
  w.arrive = { t: 46, time: "global" };
  const l = labOf(w);
  const early = strikesOf(l, l.spec.emitters[0], pulse(l, 30))[0]; // launched 20, heard 33.3
  assert.equal(early.state, "arrived");
  const w2 = plain();
  w2.arrive = { t: 30, time: "global" };
  const l2 = labOf(w2);
  const late = strikesOf(l2, l2.spec.emitters[0], pulse(l2, 41))[0]; // launched 40
  assert.equal(late.state, "unlaunched");
  assert.match(strikeText([{ world: "B", launch: 40, list: [late] }]), /left at t 40\.0, after the arrival change at t 30/);
});

test("an ARRIVE front meets the pulse where the pulse's own clock reaches the retarded time (analytic)", () => {
  // front from the probe side at 12 units/s, the pulse flies at 6 from x=10: they meet at x = 36.67, t = 44.44
  const w = plain();
  w.arrive = { t: 40, medium: "uniform", front: { x: 90, y: 50, speed: 12 } };
  const l = labOf(w);
  const list = strikesOf(l, l.spec.emitters[0], pulse(l, 41));
  assert.equal(list.length, 1);
  assert.equal(list[0].state, "flying");
  assert.ok(Math.abs(list[0].s - 26.67) < 0.6 && Math.abs(list[0].at[0] - 36.67) < 0.6, `${list[0].s}`);
  assert.ok(Math.abs(list[0].t - 44.44) < 0.2, `t ${list[0].t}`);
});

test("a front that never meets the pulse: delivered before it arrives, or left after it passed", () => {
  const slow = plain();
  slow.arrive = { t: 46, medium: "uniform", front: { x: 10, y: 50, speed: 3 } }; // the pulse outruns it all the way
  const l = labOf(slow);
  const k = strikesOf(l, l.spec.emitters[0], pulse(l, 41))[0];
  assert.equal(k.state, "arrived");
  assert.ok(Math.abs(k.t - (46 + 80 / 3)) < 0.05, `t ${k.t}`);
  const fast = plain();
  fast.arrive = { t: 30, medium: "uniform", front: { x: 10, y: 50, speed: 50 } };
  const l2 = labOf(fast);
  assert.equal(strikesOf(l2, l2.spec.emitters[0], pulse(l2, 41))[0].state, "unlaunched");
});

test("a TIME edit with a front switches each clock domain at its own moment", () => {
  const w = withDomain();
  w.arrive = { t: 44, time: "global", front: { x: 10, y: 50, speed: 12 } };
  const l = labOf(w);
  const list = strikesOf(l, l.spec.emitters[0], pulse(l, 41));
  assert.equal(list.length, 1);
  assert.equal(list[0].domain, "d1");
  assert.ok(Math.abs(list[0].t - (44 + 40 / 12)) < 1e-6, `t ${list[0].t}`);
  assert.match(strikeText([{ world: "B", launch: 40, list }]), /reached the clock of d1 at t 47\.33/);
});

test("worlds without an ARRIVE edit or a law change get no marks", () => {
  const l = labOf(plain());
  assert.deepEqual(strikesOf(l, l.spec.emitters[0], pulse(l, 41)), []);
});

test("under PATH·BENT an ARRIVE mark lies on the route taken, not on the chord", () => {
  const w = defaultWorld();
  w.laws = { ...LAWFUL, path: "bent" };
  w.domains = [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: 0.1, changes: [] }];
  w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
  const a = newLab(w), b = forkLab(a);
  a.probe = b.probe = [90, 50];
  b.t = 46;
  assert.equal(setArrive(b), null);
  const row = effectsOf(a, b).rows[0];
  const k = row.strikes[0].list[0];
  assert.equal(k.bent, true);
  assert.equal(k.state, "flying");
  assert.ok(k.of > 80, `route ${k.of}`);
  assert.ok(Math.abs(k.at[1] - 50) > 0.5 || k.at[0] < 30, `mark ${k.at} sits on the chord`);
  assert.match(row.path, /units along the bent route when the arrival change struck at t 46/);
});
