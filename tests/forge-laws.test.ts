import test from "node:test";
import assert from "node:assert/strict";
import type { Laws } from "../src/core/laws/index.js";
import { asTrial, decodeTrial, encodeTrial, forge, keepOf, lawKeepBroken } from "../src/lab/forge.js";
import { adjust, cycleLaw, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { designOf, designWorld } from "../src/lab/trials.js";
import type { Design } from "../src/lab/trials.js";
import { lawsOf } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const goal = { kind: "court" as const };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const labOf = (w: WorldSpec): Lab => { const l = newLab(clone(w)); l.t = 40; return l; };
const drop = (l: Lab, k: "lossPow" | "noisePow" | "limit" | "spread") => { const x = { ...lawsOf(l.spec) }; delete x[k]; l.spec.laws = x; rebuild(l); };
const set = (l: Lab, o: Partial<Laws>) => { l.spec.laws = { ...lawsOf(l.spec), ...o }; rebuild(l); };

function repaired(d: Design): WorldSpec {
  const l = labOf(designWorld(d));
  while (lawsOf(l.spec).dim !== d.goalDim) cycleLaw(l, "dim");
  if (d.nearest) set(l, { spread: d.goalDim - 1 });
  if (d.lossPow !== undefined) drop(l, "lossPow");
  if (d.noisePow !== undefined) drop(l, "noisePow");
  if (d.limit !== undefined) for (let i = 0; i < 12 && (l.spec.domains.find((x) => x.id === "f")?.rate ?? 0) > d.limit; i++) adjust(l, { kind: "domain", id: "f" }, "rate", -1);
  return l.spec;
}

test("court goal: the measured laws of the start world become the keep rules", () => {
  const withAll = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(designOf).find((d) => d.lossPow !== undefined && d.noisePow !== undefined && d.limit !== undefined) as Design;
  const k = keepOf(designWorld(withAll), goal).laws;
  assert.ok(k);
  assert.equal(k?.spread, withAll.n);
  assert.equal(k?.spreadTol, withAll.nearest ? 0.45 : 0);
  assert.equal(k?.loss, withAll.loss);
  assert.equal(k?.noise, withAll.noise);
  assert.equal(k?.wells, 1);
  assert.equal(k?.limit, withAll.limit);
  assert.deepEqual(k?.lanes, ["f"]);
  assert.equal(keepOf(designWorld(withAll), { kind: "damped" }).laws, undefined, "only the court goal locks laws");
  assert.equal(keepOf({ v: 1, rootSpeed: 6, domains: [], emitters: [] }, goal).laws, undefined, "a world with no measured laws keeps nothing extra");
});

test("forge court on designed universes: the honest repair seals and round-trips; every shortcut is refused", () => {
  for (let s = 1; s <= 40; s++) {
    const d = designOf(s), start = designWorld(d);
    const ok = forge("Designed", goal, 40, start, repaired(d));
    assert.equal(ok.ok, true, `seed ${s}: ${ok.ok ? "" : ok.why}`);
    if (!ok.ok) continue;
    const back = decodeTrial(encodeTrial(ok.trial));
    assert.ok(back, `seed ${s} link`);
    const t = asTrial(back as NonNullable<typeof back>);
    assert.equal(t.check(labOf(repaired(d))).ok, true);
    assert.equal(t.check(labOf(start)).ok, false);
    assert.ok(t.brief.includes("measured laws"));
    const shortcut = (f: (l: Lab) => void, why: string) => {
      const l = labOf(repaired(d)); f(l); rebuild(l);
      assert.equal(t.check(l).ok, false, `seed ${s}: ${why}`);
      assert.equal(forge("x", goal, 40, start, l.spec).ok, false, `seed ${s}: forge accepted ${why}`);
    };
    shortcut((l) => set(l, { spread: d.goalDim === 6 ? 4 : d.goalDim, dim: d.goalDim === 6 ? 5 : d.goalDim + 1 }), "SPREAD moved");
    if (d.lossPow !== undefined) shortcut((l) => set(l, { loss: 0 }), "loss off");
    if (d.noisePow !== undefined) {
      shortcut((l) => set(l, { noise: 0 }), "noise off");
      shortcut((l) => { l.spec.domains = l.spec.domains.filter((x) => x.id !== "w"); }, "well deleted");
    }
    if (d.limit !== undefined) {
      shortcut((l) => drop(l, "limit"), "limit removed");
      shortcut((l) => set(l, { limit: d.limit as number * 2 }), "limit raised");
      shortcut((l) => set(l, { time: "global" }), "global time");
      shortcut((l) => { l.spec.domains = l.spec.domains.filter((x) => x.id !== "f"); }, "lane deleted");
    }
  }
});

test("lawKeepBroken: nothing to keep means nothing broken; the lane may slow but not vanish", () => {
  assert.equal(lawKeepBroken(labOf(designWorld(designOf(1))), undefined), null);
  const d = [...Array(60).keys()].map((i) => designOf(i + 1)).find((x) => x.limit !== undefined) as Design;
  const k = keepOf(designWorld(d), goal).laws;
  const l = labOf(repaired(d));
  assert.equal(lawKeepBroken(l, k), null);
  l.spec.domains.find((x) => x.id === "f")!.rate = 1.1; rebuild(l);
  assert.match(lawKeepBroken(l, k) as string, /keep lane f/);
});
