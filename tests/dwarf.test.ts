import { test } from "node:test";
import assert from "node:assert/strict";
import { ROWS, HALOS, seen, clocked, halo } from "../src/lab/dwarf.js";
import { DWARF, MILKY, miss, verdict, both, orbit, speed } from "../src/lab/galaxy.js";

const near = (a: number, b: number, tol: number): void => assert.ok(Math.abs(a - b) <= tol, `${a} against ${b}`);
test("the copied rows are used as they stand, and join up inside and outside", () => {
  assert.equal(ROWS.length, 12);
  for (const [r, v, , gas, star] of ROWS) { near(clocked(r), v, 1e-9); near(seen(r, 0), gas * gas + 0.7 * star * star, 1e-6); }
  for (const r of [0.49, 5.92]) for (const m of [0, 1, 2]) near(seen(r - 1e-7, m), seen(r + 1e-7, m), 1e-3);
  // the gas alone at the last row should pull like a few hundred million Suns
  near(15.64 ** 2 * 5.92 / 4.30091e-6 / 1e8, 3.4, 0.2);
});
test("our two-number halos are the best nearby fits", () => {
  HALOS.forEach(([rho, core], m) => {
    const rms = (a: number, b: number): number => Math.sqrt(ROWS.reduce((s, [r, v]) => s + (Math.sqrt(seen(r, m) + a / rho * halo(r, m) * (b === core ? 1 : (1 - b / r * Math.atan(r / b)) * b * b / ((1 - core / r * Math.atan(r / core)) * core * core))) / v - 1) ** 2, 0) / 12);
    for (const [a, b] of [[rho * 1.03, core], [rho * 0.97, core], [rho, core * 1.03], [rho, core * 0.97]] as const) assert.ok(rms(a, b) > rms(rho, core), `${m} ${a} ${b}`);
    near(100 * rms(rho, core), miss(1, 1, m, DWARF).rms, 1e-6);
  });
});
test("the Milky Way's own numbers are unchanged", () => {
  near(miss(2, 1, 0).rms, 2.4, 0.3); near(miss(2, 1, 1).rms, 6.6, 0.3);
  assert.equal(verdict(2, 1, MILKY).word, "CANNOT TELL"); near(speed(8.122, 1, 1, 0), MILKY.speed(8.122, 1, 1, 0), 1e-9);
});
test("DDO 154: visible matter alone and the changed law break, a fitted halo fits", () => {
  near(miss(0, 1, 0, DWARF).rms, 54.3, 0.3); near(miss(0, 1, 1, DWARF).rms, 60.0, 0.3);
  near(miss(2, 1, 0, DWARF).rms, 25.3, 0.3); near(miss(2, 1, 1, DWARF).rms, 10.8, 0.3);
  assert.equal(verdict(0, 1, DWARF).state, "fail"); assert.equal(verdict(2, 1, DWARF).state, "fail");
  assert.match(verdict(2, 1, DWARF).line, /too fast.*almost nothing/);
  assert.equal(verdict(1, 1, DWARF).word, "FITS, BUT WAS FITTED");
});
test("no distance or tilt in a wide range saves the changed law while stars weigh 0.2 or more", () => {
  let best = Infinity;
  for (let d = 0.85; d <= 1.1; d += 0.01) for (let v = 0.94; v <= 1.14; v += 0.01) {
    const e = ROWS.map(([r, vo, , gas, star]) => { const b = (gas * gas + 0.2 * star * star) * d, g = b / (r * d); return Math.sqrt(r * d * g / (1 - Math.exp(-Math.sqrt(g / (1.2e-10 * 3.0857e19 / 1e6))))) / (vo * v) - 1; });
    best = Math.min(best, 100 * Math.sqrt(e.reduce((a, x) => a + x * x, 0) / e.length));
  }
  assert.ok(best > 5, `${best}`);
});
test("no setting of the changed law saves both galaxies, and dark matter is only fitted", () => {
  for (let amount = 0; amount < 4; amount++) assert.notEqual(both(2, amount).state, "pass");
  assert.equal(both(2, 1).state, "fail"); assert.equal(both(0, 1).state, "fail"); assert.equal(both(1, 1).word, "FITS, BUT WAS FITTED");
});
test("without hidden mass a DDO 154 star leaves; with it, it stays near", () => {
  const bare = orbit(3, 0, 1, 0, DWARF), held = orbit(3, 1, 1, 0, DWARF);
  assert.ok(bare.far > 30, `${bare.far}`); assert.ok(held.near > 2.5 && held.far < 3.6, `${held.near} ${held.far}`);
});
