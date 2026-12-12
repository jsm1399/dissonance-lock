import test from "node:test";
import assert from "node:assert/strict";
import { shelf } from "../src/lab/shelf.js";
import { asTrial, canFree, checkGoal, decodeTrial, encodeTrial, flipPath, forge, judge, keepOf, placeProbe, probeOf, skyOf } from "../src/lab/forge.js";
import type { CustomTrial } from "../src/lab/forge.js";
import { lawsOf } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { cycleLaw, moveSel, newLab, settleBent } from "../src/lab/lab.js";

const play = (ct: CustomTrial, edit?: (l: ReturnType<typeof newLab>) => void) => {
  const tr = asTrial(ct), l = newLab(tr.world());
  l.t = tr.t;
  if (tr.probe) placeProbe(l, tr.probe);
  edit?.(l);
  settleBent(l);
  return tr.check(l, { guess: null });
};

test("shelf: every entry is sealed by the Forge, free-PATH, and survives its own link", () => {
  const all = shelf();
  assert.equal(all.length, 3);
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
  for (const e of all.slice(0, 2)) {
    assert.equal(e.trial.free, "path");
    assert.ok(canFree(e.trial.goal));
    assert.equal(lawsOf(e.trial.world).path, "straight", "it starts on chords");
    const back = decodeTrial(encodeTrial(e.trial));
    assert.ok(back, `${e.id} link decodes`);
    assert.deepEqual(back?.free, "path");
    assert.ok(encodeTrial(e.trial).length < 1500, "link stays compact");
  }
});

test("shelf: start fails, flipping PATH solves it, moving the probe or touching the sky does not", () => {
  for (const e of shelf().slice(0, 2)) {
    const start = play(e.trial);
    assert.equal(start.ok, false, `${e.id} start: ${start.status}`);
    const solved = play(e.trial, (l) => { cycleLaw(l, "path"); });
    assert.equal(solved.ok, true, `${e.id} solved: ${solved.status}`);
    const moved = play(e.trial, (l) => { moveSel(l, { kind: "probe", id: "probe" }, [8, 8]); });
    assert.equal(moved.ok, false);
    assert.match(moved.status, /pinned/);
    const sky = play(e.trial, (l) => { cycleLaw(l, "path"); cycleLaw(l, "loss"); });
    assert.equal(sky.ok, false);
    assert.match(sky.status, /only the PATH law may move/);
  }
});

test("free law: sky ignores PATH only; brief names the knob without giving the setting", () => {
  const e = shelf()[0], w = e.trial.world;
  assert.equal(skyOf(w, "path"), skyOf(flipPath(w), "path"));
  assert.notEqual(skyOf(w), skyOf(flipPath(w)));
  const brief = asTrial(e.trial).brief;
  assert.match(brief, /PATH/);
  assert.doesNotMatch(brief, /bent/i);
});

test("forge: a free law needs a probe goal, a pinned probe, and a repair that really flips PATH", () => {
  const e = shelf()[0], w = e.trial.world, p = e.trial.probe as { x: number; y: number };
  const g = e.trial.goal;
  assert.equal(forge("x", { kind: "court" }, 80, w, flipPath(w), p, p, "path").ok, false);
  const moved = forge("x", g, 80, w, flipPath(w), p, { x: 5, y: 5 }, "path");
  assert.equal(moved.ok, false);
  assert.match((moved as { why: string }).why, /pinned/);
  const same = forge("x", g, 80, w, w, p, p, "path");
  assert.equal(same.ok, false, "no repair, no seal");
  const changedSky: WorldSpec = { ...flipPath(w), rootSpeed: w.rootSpeed + 1 };
  assert.equal(forge("x", g, 80, w, changedSky, p, p, "path").ok, false, "the repair may change PATH only");
});

test("links: a free-law link that nothing can solve, or that carries a bad knob, is refused", () => {
  const e = shelf()[0];
  const enc = encodeTrial(e.trial);
  assert.ok(decodeTrial(enc));
  // free on a goal that cannot use it
  const bad = encodeTrial({ ...e.trial, goal: { kind: "court" } });
  assert.equal(decodeTrial(bad), null);
  // a world that already passes on arrival
  const solvedStart: CustomTrial = { ...e.trial, world: flipPath(e.trial.world) };
  assert.equal(decodeTrial(encodeTrial(solvedStart)), null);
  // old (non-free) links still decode exactly as before
  const { free: _f, ...plain } = e.trial;
  void _f;
  const probe = e.trial.probe;
  const j = judge(plain.world, plain.goal, keepOf(plain.world, plain.goal), plain.t, probe);
  assert.equal(j.ok, false);
  assert.equal(checkGoal(newLab(plain.world), { kind: "causal" }, keepOf(plain.world, { kind: "causal" })).ok, false);
  assert.equal(probeOf(newLab(plain.world)).x, 50);
});

test("outrun: ahead of the 2c source fails, behind it passes, and without the motion there is nothing to solve", () => {
  const e = shelf()[2];
  assert.equal(play(e.trial).ok, false);
  const behind = play(e.trial, (l) => { moveSel(l, { kind: "probe", id: "probe" }, [54, 50]); });
  assert.equal(behind.ok, true, behind.status);
  const still: WorldSpec = { ...e.trial.world, emitters: e.trial.world.emitters.map(({ vx: _v, ...m }) => m) };
  const l = newLab(still); l.t = e.trial.t; l.probe = [86, 50];
  assert.equal(checkGoal(l, e.trial.goal, keepOf(still, e.trial.goal)).ok, true);
  assert.ok(decodeTrial(encodeTrial(e.trial)));
});
