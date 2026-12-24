import test from "node:test";
import assert from "node:assert/strict";
import { orbit } from "../src/lab/orbit.js";

test("escape speed in 3D is sqrt 2: below it a wide orbit is still bound", () => {
  assert.equal(orbit(3, 1.3).fate, "wide");
  assert.equal(orbit(3, 1.45).fate, "flew");
});
test("2D never lets go; a perfect circle stays a circle in every dimension", () => {
  assert.notEqual(orbit(2, 1.6).fate, "flew");
  for (const d of [2, 3, 4, 5]) {
    assert.equal(orbit(d, 1).fate, "holds");
    for (const [x, y] of orbit(d, 1).path) assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9);
  }
});
