import test from "node:test";
import assert from "node:assert/strict";
import { LAWFUL, LIMIT_STEPS, LOSSPOW_STEPS, auditRay, isLawful, parseLaws, transmit, validateLaws } from "../src/core/laws/index.js";
import type { Laws } from "../src/core/laws/index.js";
import { court, fastestEver } from "../src/lab/court.js";
import { adjust, clearDrifts, cycleLaw, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { TRIALS, LANE_MIN, LIMIT_LAW, MEMORY_LOSS } from "../src/lab/trials.js";
import { decodeWorld, encodeWorld, parseWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

const L = (o: Partial<Laws> = {}): Laws => ({ ...LAWFUL, ...o });
type Em = WorldSpec["emitters"][number];
const em = (o: Partial<Em> & Pick<Em, "id" | "pos">): Em => ({ domain: "root", period: 4, phase: 0, hue: 190, ...o });
const lane = (rate: number, laws?: Laws, changes: [number, number][] = []): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [{ id: "f", parent: "root", origin: [50, 50], scale: 1, extent: 18, echoSpeed: 6, rate, shearMin: null, changes }],
  emitters: [em({ id: "A", pos: [15, 50] })], ...(laws ? { laws } : {}),
});
const find = (l: Lab, id: string) => court(l).findings.find((f) => f.id === id)!;
const trial = (id: string) => TRIALS.find((t) => t.id === id)!;
const fresh = (id: string): Lab => { const t = trial(id), l = newLab(t.world()); l.t = t.t; return l; };
const near = (a: number, b: number, e = 1e-12) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b)), `${a} vs ${b}`);

test("laws: ABSORB and LIMIT are optional, validated, parsed; absent = exactly the old physics", () => {
  assert.equal(isLawful(L({ lossPow: 2 })), false);
  assert.equal(isLawful(L({ limit: 2 })), false);
  for (const bad of [0, -1, 5, NaN]) assert.ok(validateLaws(L({ lossPow: bad })).length > 0, `lossPow ${bad}`);
  for (const bad of [0, -2, 65, Infinity]) assert.ok(validateLaws(L({ limit: bad })).length > 0, `limit ${bad}`);
  assert.deepEqual(validateLaws(L({ lossPow: 0.5, limit: 1 })), []);
  assert.equal(parseLaws({ ...LAWFUL, lossPow: 2, limit: 4 })?.limit, 4);
  assert.equal(parseLaws({ ...LAWFUL, limit: "fast" }), null);
  for (const loss of [0, 0.01, 0.03, 0.1]) for (const x of [0.5, 1, 7.3, 20]) {
    assert.equal(transmit(L({ loss }), x), Math.exp(-loss * x), "regression: the default absorption is bit-identical");
  }
});

test("absorption is additive only at exponent 1: the energy account depends on how the path is cut otherwise", () => {
  const cut = (laws: Laws, parts: number[]) => auditRay(laws, parts.map((len, i) => ({ domain: `d${i}`, length: len })), new Set(), 100, 40).absorbedTotal;
  for (const p of [undefined, 1]) near(cut(L({ loss: 0.03, lossPow: p }), [20]), cut(L({ loss: 0.03, lossPow: p }), [10, 10]), 1e-12);
  for (const p of LOSSPOW_STEPS) {
    const a = cut(L({ loss: 0.03, lossPow: p }), [20]), b = cut(L({ loss: 0.03, lossPow: p }), [10, 10]);
    assert.ok(Math.abs(a - b) > 1e-3, `p=${p}: same path, different bookkeeping`);
    // sublinear absorbs MORE when cut in two, superlinear absorbs LESS
    assert.equal(b > a, p < 1, `p=${p}`);
  }
  // the account still balances by its own books (delivered + absorbed = emitted), so Gauss alone cannot see this
  for (const p of LOSSPOW_STEPS) assert.equal(auditRay(L({ loss: 0.03, lossPow: p }), [{ domain: "d", length: 20 }], new Set(), 100, 40).verdict, "conserved");
});

test("court ENERGY: a non-additive absorption law is violated with its two-versus-one witness, but only when loss > 0", () => {
  const w = (laws: Laws) => newLab(lane(1, laws));
  const bad = find(w(L({ loss: 0.03, lossPow: 2 })), "energy");
  assert.equal(bad.verdict, "violated");
  assert.match(bad.line, /absorption is not additive \(ABSORB 2\).*two 4-unit stretches pass 38\.3%.*one 8-unit stretch passes 14\.7%/);
  assert.equal(find(w(L({ loss: 0, lossPow: 2 })), "energy").verdict, "holds", "no absorption, nothing to compose");
  assert.equal(find(w(L({ loss: 0.03 })), "energy").verdict, "holds");
  for (const p of LOSSPOW_STEPS) assert.equal(find(w(L({ loss: 0.1, lossPow: p })), "energy").verdict, "violated", `p=${p}`);
  // Gauss is reported first when both are broken
  assert.match(find(w(L({ dim: 3, gauss: "leaky", loss: 0.03, lossPow: 2 })), "energy").line, /D3·leaky/);
  assert.match(find(w(L({ dim: 3, loss: 0.03, lossPow: 2 })), "energy").line, /absorption is not additive/, "Gauss balanced at D3: the absorption law is what remains");
});

test("court MEDIUM: a speed limit is judged on the fastest signal over the whole timeline, drifts included", () => {
  for (const rate of [1, 1.5, 2, 2.5, 3, 5]) for (const limit of LIMIT_STEPS) {
    const l = newLab(lane(rate, L({ limit }))); l.t = 40;
    assert.equal(find(l, "medium").verdict === "violated", rate > limit, `rate ${rate} limit ${limit}`);
  }
  // a drift that speeds the lane up after t=100 is caught even though the snapshot (t=40) is slow
  const d = newLab(lane(1.5, L({ limit: 2 }), [[100, 3]])); d.t = 40;
  assert.equal(find(d, "medium").verdict, "violated");
  assert.match(find(d, "medium").line, /f carries signals ×3\.00 of root: over the limit ×2/);
  assert.equal(fastestEver(d).id, "f");
  // clearing the drift repairs it
  assert.ok(clearDrifts(d, "f"));
  assert.equal(find(d, "medium").verdict, "permits");
  assert.match(find(d, "medium").line, /limit ×2 respected/);
  // no limit law: unchanged behaviour (permits, never violated)
  assert.equal(find(newLab(lane(8)), "medium").verdict, "permits");
  // uniform medium on global time can never exceed ×1
  const u = newLab(lane(3, L({ limit: 1, medium: "uniform", time: "global" }))); u.t = 40;
  assert.notEqual(find(u, "medium").verdict, "violated");
});

test("knobs: ABSORB and LIMIT walk AUTO -> steps -> AUTO and AUTO leaves the world exactly lawful", () => {
  const l = newLab(lane(1));
  const a: (number | undefined)[] = [], b: (number | undefined)[] = [];
  for (let i = 0; i <= LOSSPOW_STEPS.length; i++) a.push(cycleLaw(l, "lossPow").lossPow);
  for (let i = 0; i <= LIMIT_STEPS.length; i++) b.push(cycleLaw(l, "limit").limit);
  assert.deepEqual(a, [...LOSSPOW_STEPS, undefined]);
  assert.deepEqual(b, [...LIMIT_STEPS, undefined]);
  assert.deepEqual(l.spec.laws, LAWFUL);
});

test("links: both laws survive encode/decode, lawful worlds stay law-free, a bad value is refused", () => {
  const w = lane(3, L({ loss: 0.03, lossPow: 1.5, limit: 2 }));
  const back = decodeWorld(encodeWorld(w));
  assert.equal(back?.laws?.lossPow, 1.5);
  assert.equal(back?.laws?.limit, 2);
  assert.equal(decodeWorld(encodeWorld(lane(3)))?.laws, undefined);
  const bad = JSON.parse(JSON.stringify(w)); bad.laws.limit = 0;
  assert.equal(parseWorld(bad), null);
});

test("Trial 15 Memoryless: starts with ENERGY broken; switching loss off is refused; ABSORB LINEAR (3 clicks) passes", () => {
  const t = trial("memoryless");
  assert.equal(TRIALS.indexOf(t), 14);
  const l = fresh("memoryless");
  assert.equal(t.check(l).ok, false);
  assert.match(t.check(l).status, /ENERGY broken/);
  assert.match(find(l, "energy").line, /ABSORB 0\.5/);
  const off = fresh("memoryless"); off.spec.laws = L({ loss: 0, lossPow: 0.5 }); rebuild(off);
  assert.equal(t.check(off).ok, false);
  assert.match(t.check(off).status, /LOSS is measured at 0\.03/);
  for (const p of [1.5, 2]) { const x = fresh("memoryless"); x.spec.laws = L({ loss: MEMORY_LOSS, lossPow: p }); rebuild(x); assert.equal(t.check(x).ok, false, `p=${p}`); }
  const knob = fresh("memoryless");
  for (let i = 0; i < 3; i++) cycleLaw(knob, "lossPow");
  assert.equal(knob.spec.laws?.lossPow, undefined);
  assert.equal(t.check(knob).ok, true, t.check(knob).status);
  assert.match(t.check(knob).status, /linear/);
  assert.ok(parseWorld(t.world()));
});

test("Trial 16 Speed Limit: the lane is ×3 against a ×2 limit; lowering its rate works, the shortcuts are refused", () => {
  const t = trial("limit");
  assert.equal(TRIALS.indexOf(t), 15);
  const l = fresh("limit");
  assert.equal(t.check(l).ok, false);
  assert.match(t.check(l).status, /MEDIUM broken/);
  assert.match(find(l, "medium").line, /f carries signals ×3\.00 of root: over the limit ×2/);
  // the player's own knob: rate x0.8 per press, 3 -> 2.4 -> 1.92
  const one = fresh("limit"); adjust(one, { kind: "domain", id: "f" }, "rate", -1);
  assert.equal(t.check(one).ok, false, "×2.4 is still over");
  adjust(one, { kind: "domain", id: "f" }, "rate", -1);
  assert.equal(t.check(one).ok, true, t.check(one).status);
  assert.match(t.check(one).status, /fastest ×1\.92 within ×2/);
  // shortcuts
  const raise = fresh("limit"); raise.spec.laws = L({ limit: 4 }); rebuild(raise);
  assert.equal(t.check(raise).ok, false); assert.match(t.check(raise).status, /speed limit is the law/);
  const noLaw = fresh("limit"); delete noLaw.spec.laws!.limit; rebuild(noLaw);
  assert.equal(t.check(noLaw).ok, false);
  const flat = fresh("limit"); flat.spec.laws = L({ limit: LIMIT_LAW, time: "global" }); rebuild(flat);
  assert.equal(t.check(flat).ok, false); assert.match(t.check(flat).status, /TIME must stay LOCAL/);
  const dead = fresh("limit"); dead.spec.domains[0].rate = 1; rebuild(dead);
  assert.equal(t.check(dead).ok, false); assert.match(t.check(dead).status, new RegExp(`rate ${LANE_MIN}`));
  const gone = fresh("limit"); gone.spec.domains = []; rebuild(gone);
  assert.equal(t.check(gone).ok, false);
  // every rate on the lane's grid: the trial passes exactly when the lane is inside [1.2, 2]
  for (const r of [1, 1.19, 1.2, 1.5, 2, 2.01, 3]) {
    const x = fresh("limit"); x.spec.domains[0].rate = r; rebuild(x);
    assert.equal(t.check(x).ok, r >= LANE_MIN && r <= 2, `rate ${r}`);
  }
});
