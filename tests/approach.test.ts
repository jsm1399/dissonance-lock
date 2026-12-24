import test from "node:test";
import assert from "node:assert/strict";
import { openApproach, readings, shadowEdge, skyAngle } from "../src/lab/approach.js";

test("shadow covers half the sky at the photon sphere and more inside", () => {
  assert.ok(Math.abs(readings(3, 0).black - 0.5) < 1e-6);
  assert.ok(readings(2.1, 0).black > 0.9);
  assert.equal(skyAngle(10, shadowEdge(10) * 0.99), null);
});
test("far away, bending matches the weak-field value", () => {
  const bend = Math.PI / 2 - skyAngle(1000, Math.PI / 2)!;
  assert.ok(Math.abs(bend - 0.002) < 1e-4, String(bend));
  assert.ok(Math.abs(skyAngle(50, Math.PI - 1e-4)! - (Math.PI - 1e-4)) < 1e-3);
});
test("hovering costs less thrust at the bigger hole; no-op without a page", () => {
  assert.ok(readings(3, 0).g > 1000 * readings(3, 1).g);
  openApproach();
});
