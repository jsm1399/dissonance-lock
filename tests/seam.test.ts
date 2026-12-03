import test from "node:test";
import assert from "node:assert/strict";
import { clearEpoch, cycleEpoch, cycleLaw, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, seamCheck, seamOf, seamWorld } from "../src/lab/trials.js";
import type { Seam } from "../src/lab/trials.js";
import { lawsOf, validate } from "../src/lab/world.js";

const SI = TRIALS.findIndex((t) => t.id === "seam");
const mk = (seed: number): { lab: Lab; s: Seam } => { const s = seamOf(seed); const lab = newLab(seamWorld(s)); lab.t = 40; return { lab, s }; };
const fix = (lab: Lab, s: Seam): void => {
  for (let i = 0; i < 3 && lab.spec.epoch!.post.gauss !== "holds"; i++) cycleEpoch(lab, "gauss");
  if (lab.spec.epoch!.join !== "energy") cycleEpoch(lab, "join");
  void s;
};

const drawn: string[] = [];
function mockCtx(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = { font: "10px mono", textAlign: "left" };
  const noop = (): void => undefined;
  return new Proxy(store, {
    get(t, k: string) {
      if (k === "fillText") return (t: string) => { drawn.push(t); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

test("seam: seeds are deterministic, valid, and always a real dimension change", () => {
  let broken = 0;
  for (let seed = 0; seed < 300; seed++) {
    const s = seamOf(seed);
    assert.deepEqual(s, seamOf(seed));
    assert.ok(s.a >= 2 && s.a <= 4 && s.b >= 2 && s.b <= 5 && s.a !== s.b);
    assert.ok(s.t >= 30 && s.t <= 100 && s.t % 10 === 0);
    if (s.gauss !== "holds") broken++;
    assert.deepEqual(validate(seamWorld(s)), []);
  }
  assert.ok(broken > 90 && broken < 210, `broken-gauss share ${broken}/300`);
  assert.notDeepEqual(seamOf(1), seamOf(2));
});

test("seam: every seed is condemned at the start, with the seam in the witness", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const { lab, s } = mk(seed);
    const r = seamCheck(lab, s);
    assert.equal(r.ok, false);
    const e = court(lab).findings.find((f) => f.id === "energy");
    assert.equal(e?.verdict, "violated");
    assert.match(e?.line ?? "", /EPOCH/);
  }
});

test("seam: the intended repair (JOIN ENERGY, GAUSS back to holds) solves every seed", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const { lab, s } = mk(seed);
    fix(lab, s);
    const r = seamCheck(lab, s);
    assert.equal(r.ok, true, `seed ${seed}: ${r.status}`);
  }
});

test("seam: uniqueness sweep: only the measured seam with an energy join and a lawful new regime passes", () => {
  for (const seed of [1, 2, 3, 5, 8, 13]) {
    const s = seamOf(seed);
    for (let base = 2; base <= 6; base++) for (let post = 2; post <= 6; post++) {
      for (const join of ["flux", "energy"] as const) for (const gauss of ["holds", "leaky", "runaway"] as const) {
        const { lab } = mk(seed);
        lab.spec.laws = { ...lawsOf(lab.spec), dim: base };
        lab.spec.epoch = { ...lab.spec.epoch!, join, post: { ...lab.spec.epoch!.post, dim: post, gauss } };
        rebuild(lab);
        const ok = seamCheck(lab, s).ok;
        const want = base === s.a && post === s.b && join === "energy" && gauss === "holds";
        assert.equal(ok, want, `seed ${seed} D${base}→D${post} ${join} ${gauss}`);
      }
    }
  }
});

test("seam: removing the seam or moving its time is refused", () => {
  const { lab, s } = mk(4);
  fix(lab, s);
  assert.equal(seamCheck(lab, s).ok, true);
  lab.spec.epoch!.t = s.t + 10; rebuild(lab);
  assert.equal(seamCheck(lab, s).ok, false);
  lab.spec.epoch!.t = s.t; rebuild(lab);
  assert.equal(seamCheck(lab, s).ok, true);
  clearEpoch(lab);
  assert.equal(seamCheck(lab, s).ok, false);
});

test("seam: in the observatory only GAUSS and JOIN are knobs; strike, DIM, LAWFUL are refused", () => {
  const o = createObservatory({ onChange() {}, onExit() {}, link: () => "x", copy: async () => true, cleared: () => [] as string[], trialLink: () => "x" });
  o.openTrial(SI);
  const c = mockCtx();
  o.draw(c, 1000, 780, 1000, 0.1);
  const lab = o.lab() as Lab;
  const before = JSON.stringify(lab.spec);
  o.key("`", false);           // strike / remove
  assert.equal(JSON.stringify((o.lab() as Lab).spec), before);
  o.key("p", false);           // an unrelated law key must not touch the epoch
  assert.ok((o.lab() as Lab).spec.epoch);
  assert.ok(drawn.some((t) => t.startsWith("THEN·")) && drawn.some((t) => t.startsWith("JOIN·")), "seam knobs are on the toolbar");
  assert.ok(!drawn.some((t) => t === "EPOCH" || t.startsWith("EPOCH·") || t.startsWith("THEN·DIM")), "strike and DIM are not offered");
  const l2 = o.lab() as Lab;
  assert.equal(l2.spec.epoch?.join, "flux");
  cycleEpoch(l2, "join");
  assert.equal(l2.spec.epoch?.join, "energy");
  void cycleLaw;
});
