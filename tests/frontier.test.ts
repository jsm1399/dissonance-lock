import test from "node:test";
import assert from "node:assert/strict";
import { FRONT_STEPS, newLab, rebuild, stepFront } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, frontCheck, frontOf, frontWorld } from "../src/lab/trials.js";
import type { Front } from "../src/lab/trials.js";
import { lawsOf, parseWorld, validate } from "../src/lab/world.js";

const FI = TRIALS.findIndex((t) => t.id === "front");
const mk = (seed: number): { lab: Lab; f: Front } => { const f = frontOf(seed); const lab = newLab(frontWorld(f)); lab.t = 40; return { lab, f }; };
const setSpeed = (lab: Lab, mult: number): void => { lab.spec.epoch!.front!.speed = lab.spec.rootSpeed * mult; rebuild(lab); };

const drawn: { t: string; x: number; y: number }[] = [];
function mockCtx(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = { font: "10px mono", textAlign: "left" };
  const noop = (): void => undefined;
  return new Proxy(store, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

test("front trial: seeds are deterministic and valid, with a real window [vmin, limit] and a start over the limit", () => {
  const limits = new Set<number>();
  for (let seed = 0; seed < 300; seed++) {
    const f = frontOf(seed);
    assert.deepEqual(f, frontOf(seed));
    assert.ok(f.a !== f.b && f.a >= 2 && f.a <= 4 && f.b >= 2 && f.b <= 5);
    assert.ok(f.t >= 30 && f.t <= 100 && f.t % 10 === 0);
    assert.ok(f.x >= 15 && f.x <= 85 && f.y >= 15 && f.y <= 85);
    assert.ok(FRONT_STEPS.includes(f.vmin) && FRONT_STEPS.includes(f.v0));
    assert.ok(f.vmin <= f.limit && f.v0 > f.limit);
    limits.add(f.limit);
    const w = frontWorld(f);
    assert.deepEqual(validate(w), []);
    assert.ok(parseWorld(JSON.parse(JSON.stringify(w))) !== null);
  }
  assert.deepEqual([...limits].sort(), [1, 2, 4]);
  assert.notDeepEqual(frontOf(1), frontOf(2));
});

test("front trial: every seed is condemned at the start by MEDIUM, with the front in the witness; ENERGY is clean", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const { lab, f } = mk(seed);
    assert.equal(frontCheck(lab, f).ok, false);
    const j = court(lab);
    const m = j.findings.find((x) => x.id === "medium");
    assert.equal(m?.verdict, "violated", `seed ${seed}`);
    assert.match(m?.line ?? "", /EPOCH front/);
    assert.notEqual(j.findings.find((x) => x.id === "energy")?.verdict, "violated", "the accounting is honest: only the front is wrong");
  }
});

test("front trial: the check passes exactly for speeds in [vmin, limit] (swept over every seed and every step)", () => {
  let windowSizes = new Set<number>();
  for (let seed = 1; seed <= 120; seed++) {
    const { lab, f } = mk(seed);
    const pass: number[] = [];
    for (const m of FRONT_STEPS) {
      setSpeed(lab, m);
      if (frontCheck(lab, f).ok) pass.push(m);
    }
    const want = FRONT_STEPS.filter((m) => m >= f.vmin && m <= f.limit);
    assert.deepEqual(pass, want, `seed ${seed} (vmin ${f.vmin}, limit ${f.limit})`);
    assert.ok(want.length >= 1);
    windowSizes.add(want.length);
  }
  assert.ok(windowSizes.size >= 2, "windows differ in width across seeds");
});

test("front trial: stepFront walks the speeds and wraps, never removing the front or moving its origin", () => {
  const { lab, f } = mk(7);
  const seen: number[] = [];
  for (let i = 0; i < FRONT_STEPS.length * 2 + 1; i++) {
    stepFront(lab);
    const fr = lab.spec.epoch!.front!;
    assert.ok(fr, "front stays");
    assert.equal(fr.x, f.x); assert.equal(fr.y, f.y);
    seen.push(fr.speed / lab.spec.rootSpeed);
  }
  assert.deepEqual(new Set(seen), new Set(FRONT_STEPS));
});

test("front trial: every shortcut is refused (remove front, move time/origin/dims, change join, change or drop the limit)", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const good = (): Lab => { const { lab, f } = mk(seed); setSpeed(lab, f.limit); assert.equal(frontCheck(lab, f).ok, true, `seed ${seed} solved`); return lab; };
    const f = frontOf(seed);
    let lab = good(); delete lab.spec.epoch!.front; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); delete lab.spec.epoch; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); lab.spec.epoch!.t += 10; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); lab.spec.epoch!.front!.x += 5; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); lab.spec.epoch!.post = { ...lab.spec.epoch!.post, dim: lab.spec.epoch!.post.dim === 5 ? 4 : 5 }; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); lab.spec.laws = { ...lawsOf(lab.spec), dim: lawsOf(lab.spec).dim === 4 ? 3 : 4 }; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); lab.spec.epoch!.join = "flux"; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
    lab = good(); lab.spec.laws = { ...lawsOf(lab.spec), limit: f.limit === 8 ? 4 : 8 }; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false, "raising the limit is not a repair: it is measured");
    lab = good(); const l2 = { ...lawsOf(lab.spec) }; delete l2.limit; lab.spec.laws = l2; rebuild(lab); assert.equal(frontCheck(lab, f).ok, false);
  }
});

test("front trial: observatory offers only FRONT, steps it with a click, wraps, and refuses the other epoch knobs", () => {
  for (const seed of [3, 11, 20]) {
    const o = createObservatory({
      onChange() {}, onExit() {}, link: () => "", copy: async () => true, seedBase: () => seed - 1,
    } as never);
    o.openTrial(FI);
    const frame = (): void => { drawn.length = 0; o.draw(mockCtx(), 1000, 780, 1000, 0.01); };
    frame();
    const f = frontOf(seed);
    const names = drawn.map((d) => d.t);
    assert.ok(names.some((n) => n.startsWith("FRONT·×")), "FRONT is offered");
    for (const banned of ["EPOCH", "ORIGIN", "JOIN"]) assert.ok(!names.some((n) => n.startsWith(banned)), `${banned} hidden`);
    assert.ok(!names.some((n) => n.startsWith("THEN")));
    const click = (prefix: string): void => {
      const hit = drawn.find((d) => d.t.startsWith(prefix));
      assert.ok(hit, `${prefix} drawn`);
      o.pointerDown(hit.x, hit.y); o.pointerUp(); frame();
    };
    let lab = o.lab() as Lab;
    assert.equal(lab.spec.epoch?.front?.speed, 6 * f.v0);
    // walk the speeds by clicking until the trial reports done (it must happen within one lap)
    let solved = false;
    for (let i = 0; i < FRONT_STEPS.length && !solved; i++) {
      click("FRONT·×");
      lab = o.lab() as Lab;
      assert.ok(lab.spec.epoch?.front, "front never removed");
      if (o.trialState()?.ok) solved = true;
    }
    assert.ok(solved, `seed ${seed} solvable by clicking FRONT`);
    const sp = lab.spec.epoch!.front!.speed / 6;
    assert.ok(sp >= f.vmin && sp <= f.limit);
    // hotkey backtick (EPOCH) and LAWFUL are refused: the change is data
    o.key("`", false); frame();
    assert.ok((o.lab() as Lab).spec.epoch, "backtick does not remove the epoch");
    const lw = drawn.find((d) => d.t === "LAWFUL");
    if (lw) { o.pointerDown(lw.x, lw.y); o.pointerUp(); frame(); }
    assert.ok((o.lab() as Lab).spec.epoch?.front, "LAWFUL keeps the front");
  }
});
