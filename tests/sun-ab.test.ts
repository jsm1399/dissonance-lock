import { test } from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";
import { defaultWorld } from "../src/lab/world.js";
import { CORONA, DEFAULT_SETUP, PLANETS, decodeSun, density, encodeSun, plasmaDelay, readSun, solveGravity, sunCauses, sunDelay, sunVerdict, createSunBench } from "../src/lab/sun.js";

const AU = 1.495978707e11, R = 6.957e8, C = 299792458;

test("the density models reproduce the values their source tabulates at 20 Sun radii and 1 AU", () => {
  // Verma et al. 2013, Table 3: Leblanc 847 and 7.2; Muhleman 1231 ± 64 and 9 ± 3
  assert.ok(Math.abs(density(1, 20) / 847 - 1) < 0.01);
  assert.ok(Math.abs(density(1, 215) / 7.2 - 1) < 0.02);
  assert.ok(Math.abs(density(2, 20) / 1231 - 1) < 0.06);
  assert.ok(Math.abs(density(2, 215) - 9) < 3);
});

test("the summed quiet-Sun delay matches the closed-form integrals", () => {
  for (const p of PLANETS) for (const n of [1.6, 3, 10, 80]) {
    const b = n * R, th = [-Math.acos(b / AU), Math.acos(b / (p.au * AU))];
    const F = [
      (t: number) => t,
      (t: number) => t / 2 + Math.sin(2 * t) / 4,
      (t: number) => 3 * t / 8 + Math.sin(2 * t) / 4 + Math.sin(4 * t) / 32,
    ];
    const int = (i: number): number => F[i](th[1]) - F[i](th[0]);
    // ∫ (R/r)^k dl = R^k / b^(k-1) ∫ cos^(k-2)
    const total = 0.33e6 * R / n * int(0) + 0.41e7 * R / n ** 3 * int(1) + 0.8e8 * R / n ** 5 * int(2);
    const exact = 2 * total / (2 * C * 1.24e4 * 2300 ** 2) * 1e6;
    assert.ok(Math.abs(plasmaDelay(p.au, n, 1, 2.3) / exact - 1) < 1e-3, `${p.name} ${n}`);
  }
});

test("the corona falls as 1/f² and two bands recover gravity whatever the corona does", () => {
  const lo = plasmaDelay(1.5237, 3, 1, 2.3), hi = plasmaDelay(1.5237, 3, 1, 8.4);
  assert.ok(Math.abs(lo / hi - (8.4 / 2.3) ** 2) < 1e-9);
  const g = sunDelay(1.5237, 3);
  assert.ok(Math.abs(solveGravity(g + lo, g + hi, 2.3, 8.4) - g) < 1e-9);
  for (const corona of [0, 1, 2]) for (const link of [0, 1]) assert.ok(Math.abs(readSun({ ...DEFAULT_SETUP, corona, link }).solved! - sunDelay(1.5237, 10)) < 1e-9);
});

test("closer in than any model reaches, no corona number is invented", () => {
  const r = readSun({ ...DEFAULT_SETUP, near: 0 });
  assert.equal(r.tLo, null); assert.equal(r.pLo, null); assert.equal(r.solved, null); assert.ok(r.g > 240);
  assert.equal(readSun({ ...DEFAULT_SETUP, near: 0, corona: 0 }).tLo, r.g);
  assert.equal(readSun({ ...DEFAULT_SETUP, near: 2, corona: 2 }).extrapolated, true);
  assert.equal(readSun({ ...DEFAULT_SETUP, near: 3, corona: 2 }).extrapolated, false);
});

test("the verdict says which effect moved", () => {
  const a = DEFAULT_SETUP;
  assert.match(sunVerdict({ ...a, corona: 2 }, a), /^Gravity holds at .*only the corona/);
  assert.match(sunVerdict({ ...a, gravity: false }, a), /same −.*mark of gravity/);
  assert.match(sunVerdict({ ...a, near: 1 }, a), /^Two things moved/);
  assert.match(sunVerdict({ ...a, corona: 0, link: 1 }, { ...a, corona: 0 }), /Nothing measurable/);
  assert.match(sunVerdict({ ...a, near: 0 }, a), /cannot be compared/);
  assert.match(sunVerdict({ ...a, near: 0, gravity: false }, null), /nothing can be computed/);
  assert.match(sunVerdict(a, a), /^A is pinned/);
});

test("causes: one change is named; several are each undone alone", () => {
  const a = DEFAULT_SETUP;
  assert.deepEqual(sunCauses(a, { ...a, corona: 2 }), [{ label: "corona quiet Sun → active Sun", alone: "" }]);
  const two = sunCauses(a, { ...a, corona: 2, gravity: false });
  assert.equal(two.length, 2);
  assert.match(two[0].alone, /gravity \+/);
  assert.doesNotMatch(two[0].alone, /corona/);
  assert.match(two[1].alone, /low-band corona −/);
});

test("link codes round-trip and reject anything else", () => {
  const a = DEFAULT_SETUP, b = { planet: 0, near: 5, gravity: false, corona: 2, link: 1 };
  assert.deepEqual(decodeSun(encodeSun(b, a)), { now: b, pinned: a });
  assert.deepEqual(decodeSun(encodeSun(a, null)), { now: a, pinned: null });
  for (const bad of ["", "99999", "2310", "23101-", "23101-231", "23101 ", "26101", "23131", "<img>"]) assert.equal(decodeSun(bad), null, bad);
  const bench = createSunBench();
  assert.equal(bench.load("nope"), false);
  assert.equal(bench.load("03021-23110"), true);
  assert.equal(bench.code(), "03021-23110");
  bench.act("sun:swap"); assert.equal(bench.code(), "23110-03021");
  bench.act("sun:end"); bench.act("sun:pin"); bench.act("sun:c:2"); assert.equal(bench.code(), "23120-23110");
  assert.equal(CORONA.length, 3);
});

test("panel: pin, change, copy the link, and no key edits the world behind the Sun view", async () => {
  const drawn: { t: string; x: number; y: number }[] = [], copied: string[] = [];
  const noop = (): void => undefined;
  const ctx = new Proxy({ font: "10px mono" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "fillRect") return (x: number, y: number, w: number) => { if (x === 0 && y === 0 && w === 1000) drawn.length = 0; };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ rail: true, onChange() {}, onExit() {}, link: () => "", copy: async (s: string) => { copied.push(s); return true; }, sunLink: (c: string) => `x#sun=${c}` } as never);
  o.open(defaultWorld());
  const frame = (): void => { o.draw(ctx, 1000, 760, 1000, 0.01); };
  const click = (re: RegExp): void => { const h = drawn.find((d) => re.test(d.t)); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(); };
  assert.equal(o.openSun("junk"), false);
  assert.equal(o.openSun("23110"), true);
  frame();
  click(/^PIN THIS AS A$/); click(/^ACTIVE SUN$/); click(/^COPY LINK$/);
  assert.deepEqual(copied, ["x#sun=23120-23110"]);
  assert.ok(drawn.some((d) => /^Gravity holds at/.test(d.t)));
  const rev = o.lab()!.rev;
  for (const k of ["delete", "3", "t", "b", "[", " "]) o.key(k, false);
  assert.equal(o.lab()!.rev, rev);
  o.key("escape", false); frame();
  assert.ok(!drawn.some((d) => d.t === "BACK"));
});
