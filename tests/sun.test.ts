import { test } from "node:test";
import assert from "node:assert/strict";
import { CLOSEST, PLANETS, sunDelay } from "../src/lab/sun.js";

test("summed index matches the closed-form Shapiro delay", () => {
  const AU = 1.495978707e11, R = 6.957e8, k = 4 * 1.32712440018e20 / 299792458 ** 3;
  for (const p of PLANETS) for (const n of CLOSEST) {
    const b = n * R, leg = (r: number): number => Math.sqrt(r * r - b * b) + r;
    const exact = k * Math.log(leg(AU) * leg(p.au * AU) / (b * b)) * 1e6;
    assert.ok(Math.abs(sunDelay(p.au, n) - exact) < 0.01, `${p.name} ${n}`);
  }
});

test("a grazing echo to Mars is about 247 microseconds late", () => {
  assert.ok(Math.abs(sunDelay(1.5237, 1) - 247) < 2);
});
