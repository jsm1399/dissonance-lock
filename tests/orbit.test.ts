import test from "node:test";
import assert from "node:assert/strict";
import { orbit } from "../src/lab/orbit.js";

test("3D: a nudged orbit stays where Kepler says", () => {
  for (const v of [0.97, 1.03]) {
    const o = orbit(3, v), rs = o.path.map(([x, y]) => Math.hypot(x, y)), other = v * v / (2 - v * v);
    assert.equal(o.fate, "holds");
    assert.ok(Math.abs(Math.min(...rs) - Math.min(1, other)) < 0.002);
    assert.ok(Math.abs(Math.max(...rs) - Math.max(1, other)) < 0.002);
  }
});
test("2D holds; 4D and 5D do not", () => {
  for (const v of [0.97, 1.03]) assert.equal(orbit(2, v).fate, "holds");
  for (const d of [4, 5]) { assert.equal(orbit(d, 0.97).fate, "fell"); assert.equal(orbit(d, 1.03).fate, "flew"); }
});
test("4D fall time matches the closed form", () => {
  const o = orbit(4, 0.97);
  assert.ok(Math.abs(o.time - Math.sqrt((1 - 0.2 * 0.2) / (1 - 0.97 * 0.97))) < 0.02);
});
