import { test } from "node:test";
import assert from "node:assert/strict";
import { DATA, R_SUN, j1, disk, visible, visibleExact, speed, miss, verdict, orbit } from "../src/lab/galaxy.js";

const near = (a: number, b: number, tol: number): void => assert.ok(Math.abs(a - b) <= tol, `${a} against ${b}`);
test("the copied table gives back the paper's own fit: 229 km/s at the Sun, falling 1.7 a kpc", () => {
  const pts = DATA.filter((p) => p[0] <= 20.5), w = pts.map((p) => 2 / (p[2] + p[3]));
  const sum = (f: (r: number, s: number) => number): number => pts.reduce((a, p, i) => a + w[i]! ** 2 * f(p[0] - R_SUN, p[1]), 0);
  const n = sum(() => 1), x = sum((r) => r), y = sum((_, s) => s), xx = sum((r) => r * r), xy = sum((r, s) => r * s), slope = (n * xy - x * y) / (n * xx - x * x);
  assert.equal(DATA.length, 38);
  near(slope, -1.7, 0.1); near((y - slope * x) / n, 229, 0.3);
});
test("Bessel J1 and the disk integral agree with values computed by SciPy", () => {
  near(j1(1.8411838), 0.5818652, 1e-6); near(j1(12), -0.2234471, 1e-6); near(j1(50), -0.0975118, 1e-6);
  near(disk(5.17, 1e10, 2.35, 0), 7081, 4);
  near(disk(R_SUN, 3.65e10, 2.35, 0.14), 21727, 20);
  near(disk(12 * 2.35 - 0.01, 3.65e10, 2.35, 0.14) / disk(12 * 2.35 + 0.01, 3.65e10, 2.35, 0.14), 1, 0.01);
});
test("visible matter alone is far too slow at the Sun, and the table matches the sum", () => {
  near(Math.sqrt(visible(R_SUN, 0)), 183.8, 0.3); near(Math.sqrt(visible(R_SUN, 1)), 172.3, 0.3);
  for (const r of [6.1, 19.9, 41, 77]) for (const m of [0, 1]) near(visible(r, m) / visibleExact(r, m), 1, 0.004);
});
test("the published halos give the measured speed at the Sun", () => { for (const m of [0, 1]) near(speed(R_SUN, 1, 1, m), 229, 6); });
test("verdicts: visible only breaks, dark matter fits because fitted, changed law hangs on the visible mass", () => {
  assert.ok(miss(0, 1, 0).rms > 20 && miss(0, 1, 1).rms > 30);
  assert.equal(verdict(0, 1).state, "fail");
  assert.equal(verdict(1, 1).word, "FITS, BUT WAS FITTED");
  assert.equal(verdict(1, 0).state, "fail"); assert.equal(verdict(1, 3).state, "fail");
  near(miss(2, 1, 0).rms, 2.4, 0.3); near(miss(2, 1, 1).rms, 6.6, 0.3);
  assert.equal(verdict(2, 1).word, "CANNOT TELL");
});
test("our Sun stays near its circle with dark matter and swings far out without it", () => {
  const held = orbit(R_SUN, 1, 1, 0), bare = orbit(R_SUN, 0, 1, 0);
  assert.ok(held.near > R_SUN * 0.9 && held.far < R_SUN * 1.1, `${held.near} ${held.far}`);
  assert.ok(bare.near > R_SUN * 0.99 && bare.far > R_SUN * 1.8, `${bare.far}`);
});
