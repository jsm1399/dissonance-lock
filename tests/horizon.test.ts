import test from "node:test";
import assert from "node:assert/strict";
import { deflection, holeAllows, shadowUas, CRITICAL } from "../src/lab/horizon.js";

test("bending matches the weak-field limit and captures inside the critical ray", () => {
  assert.ok(Math.abs(deflection(1000)! - (4e-3 + 15 * Math.PI / 4e6)) < 2e-5);
  assert.ok(deflection(5.3)! > 2);
  assert.equal(deflection(CRITICAL - 0.01), null);
});
test("shadow sizes and the telescope's verdict", () => {
  assert.ok(Math.abs(shadowUas(0, 2) - 53.2) < 0.5);
  assert.ok(Math.abs(shadowUas(1, 2) - 39.7) < 0.5);
  assert.equal(holeAllows(0, 2), true);
  assert.equal(holeAllows(0, 4), false);
});
