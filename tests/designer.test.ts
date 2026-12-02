import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL, NOISEPOW_STEPS } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { court } from "../src/lab/court.js";
import { adjust, cycleLaw, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { DESIGN_LIMITS, LANE_MIN, TRIALS, designBrief, designCheck, designOf, designWorld } from "../src/lab/trials.js";
import type { Design } from "../src/lab/trials.js";
import { lawsOf, validate } from "../src/lab/world.js";

const trial = TRIALS.find((t) => t.id === "designer")!;
const fresh = (seed: number): Lab => { const l = newLab(trial.world(seed)); l.t = trial.t; return l; };
const ok = (l: Lab, seed: number) => trial.check(l, { guess: null, seed }).ok;
const set = (l: Lab, o: Partial<Laws>) => { l.spec.laws = { ...lawsOf(l.spec), ...o }; rebuild(l); };
const drop = (l: Lab, k: "lossPow" | "noisePow" | "spread") => { const x = { ...lawsOf(l.spec) }; delete x[k]; l.spec.laws = x; rebuild(l); };
const faults = (d: Design) => (d.lossPow !== undefined ? 1 : 0) + (d.noisePow !== undefined ? 1 : 0) + (d.limit !== undefined ? 1 : 0);

/** the intended repair, done with the Observatory's own operations */
function solve(l: Lab, d: Design): void {
  while (lawsOf(l.spec).dim !== d.goalDim) cycleLaw(l, "dim");
  if (d.nearest) set(l, { spread: d.goalDim - 1 });
  if (d.lossPow !== undefined) drop(l, "lossPow");
  if (d.noisePow !== undefined) drop(l, "noisePow");
  if (d.limit !== undefined) for (let i = 0; i < 12 && (l.spec.domains.find((x) => x.id === "f")?.rate ?? 0) > d.limit; i++) adjust(l, { kind: "domain", id: "f" }, "rate", -1);
}

test("designer is trial 18 and its seeds are deterministic, valid and always broken", () => {
  assert.equal(TRIALS[17].id, "designer");
  const seen = new Set<string>();
  for (let s = 0; s < 300; s++) {
    const d = designOf(s);
    assert.deepEqual(d, designOf(s));
    assert.ok(d.n >= 1 && d.n <= 5 && d.goalDim === Math.floor(d.n) + 1 && d.startDim !== d.goalDim && d.startDim >= 2 && d.startDim <= 6);
    assert.equal(d.nearest === true, !Number.isInteger(d.n));
    assert.ok(faults(d) >= 1 && faults(d) <= 3);
    seen.add(JSON.stringify(d));
    const w = designWorld(d);
    assert.deepEqual(validate(w), [], `seed ${s}`);
    const l = fresh(s);
    assert.equal(ok(l, s), false, `seed ${s} starts solved`);
    assert.equal(court(l).clean, false, `seed ${s}: the court must condemn the start`);
    assert.ok(designBrief(d).includes(`r^-${d.n}`));
  }
  assert.ok(seen.size > 250, "seeds give varied universes");
  const share = [...seen].filter((j) => JSON.parse(j).nearest).length / seen.size;
  assert.ok(share > 0.15 && share < 0.45, `nearest share ${share}`);
  for (let f = 0; f <= 3; f++) assert.ok([...seen].some((j) => faults(JSON.parse(j)) === f + (f === 0 ? 1 : 0)));
});

test("designer: the intended repair solves every seed (always solvable, lane reachable by presses)", () => {
  for (let s = 1; s <= 150; s++) {
    const d = designOf(s), l = fresh(s);
    solve(l, d);
    const r = trial.check(l, { guess: null, seed: s });
    assert.equal(r.ok, true, `seed ${s} ${JSON.stringify(d)}: ${r.status}`);
  }
});

test("designer: every shortcut is refused", () => {
  for (let s = 1; s <= 60; s++) {
    const d = designOf(s);
    const base = () => { const l = fresh(s); solve(l, d); return l; };
    const x1 = base(); set(x1, { spread: d.goalDim === 6 ? 4 : d.goalDim, dim: d.goalDim === 6 ? 5 : d.goalDim + 1 }); assert.equal(ok(x1, s), false, `seed ${s}: SPREAD moved to a balanced elsewhere`);
    if (!d.nearest) { const x2 = base(); delete (x2.spec.laws as Laws).spread; rebuild(x2); assert.equal(ok(x2, s), false, `seed ${s}: SPREAD dropped`); }
    else { const x2 = base(); delete (x2.spec.laws as Laws).spread; rebuild(x2); assert.equal(ok(x2, s), true, `seed ${s}: AUTO is a nearest universe`); }
    if (d.lossPow !== undefined) { const l = base(); set(l, { loss: 0 }); assert.equal(ok(l, s), false, `seed ${s}: loss switched off`); }
    if (d.noisePow !== undefined) {
      const a = base(); set(a, { noise: 0 }); assert.equal(ok(a, s), false, `seed ${s}: noise switched off`);
      const b = base(); b.spec.domains = b.spec.domains.filter((x) => x.id !== "w"); rebuild(b); assert.equal(ok(b, s), false, `seed ${s}: well deleted`);
      const c = base(); c.spec.domains.find((x) => x.id === "w")!.shearMin = null; rebuild(c); assert.equal(ok(c, s), false, `seed ${s}: well unsheared`);
    }
    if (d.limit !== undefined) {
      const a = base(); const x = { ...(a.spec.laws as Laws) }; delete x.limit; a.spec.laws = x; rebuild(a); assert.equal(ok(a, s), false, `seed ${s}: limit removed`);
      const b = base(); set(b, { limit: d.limit * 2 }); assert.equal(ok(b, s), false, `seed ${s}: limit raised`);
      const c = base(); set(c, { time: "global" }); assert.equal(ok(c, s), false, `seed ${s}: global time`);
      const e = base(); e.spec.domains = e.spec.domains.filter((q) => q.id !== "f"); rebuild(e); assert.equal(ok(e, s), false, `seed ${s}: lane deleted`);
      const f = base(); f.spec.domains.find((q) => q.id === "f")!.rate = LANE_MIN - 0.1; rebuild(f); assert.equal(ok(f, s), false, `seed ${s}: lane flattened`);
    }
  }
});

test("designer: each knob passes exactly at its one right value (uniqueness sweep)", () => {
  const fullFaults = [];
  for (let s = 1; s <= 400 && fullFaults.length < 6; s++) if (faults(designOf(s)) === 3) fullFaults.push(s);
  assert.ok(fullFaults.length >= 4, "seeds with all three faults exist");
  for (const s of [...fullFaults, 1, 2, 3, 4]) {
    const d = designOf(s);
    for (let dim = 2; dim <= 6; dim++) {
      const l = fresh(s); solve(l, d); set(l, { dim });
      assert.equal(ok(l, s), dim === d.goalDim, `seed ${s} dim ${dim}`);
    }
    if (d.nearest) for (const sp of [undefined, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, d.n]) {
      const l = fresh(s); solve(l, d); if (sp === undefined) drop(l, "spread"); else set(l, { spread: sp });
      const want = sp === undefined || sp === d.goalDim - 1;
      assert.equal(ok(l, s), want, `seed ${s} nearest ${d.n} spread ${sp}`);
    }
    for (const pow of [undefined, 0.5, 1.5, 2]) {
      if (d.lossPow !== undefined) { const l = fresh(s); solve(l, d); if (pow === undefined) drop(l, "lossPow"); else set(l, { lossPow: pow }); assert.equal(ok(l, s), pow === undefined, `seed ${s} ABSORB ${pow}`); }
      if (d.noisePow !== undefined) { const l = fresh(s); solve(l, d); if (pow === undefined) drop(l, "noisePow"); else set(l, { noisePow: pow }); assert.equal(ok(l, s), pow === undefined, `seed ${s} FADE ${pow}`); }
    }
    if (d.limit !== undefined) {
      for (const r of [1, LANE_MIN - 0.05, LANE_MIN, (LANE_MIN + d.limit) / 2, d.limit, d.limit * 1.01, d.limit * 1.6]) {
        const l = fresh(s); solve(l, d); l.spec.domains.find((q) => q.id === "f")!.rate = r; rebuild(l);
        assert.equal(ok(l, s), r >= LANE_MIN && r <= d.limit * (1 + 1e-9), `seed ${s} lane ${r}`);
      }
    }
  }
  assert.deepEqual(NOISEPOW_STEPS, [0.5, 1.5, 2]);
  assert.deepEqual(DESIGN_LIMITS.filter((x) => x < LANE_MIN), [], "every limit leaves room for the lane");
});

test("designer: the check reads the attempt seed (a different seed is a different universe)", () => {
  let s2 = 2;
  while (JSON.stringify(designOf(s2)) === JSON.stringify(designOf(1))) s2++;
  const l = fresh(1); solve(l, designOf(1));
  assert.equal(ok(l, 1), true);
  assert.equal(ok(l, s2), false);
});
