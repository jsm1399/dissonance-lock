import { test } from "node:test";
import assert from "node:assert/strict";
import { THEIR_SPACES, ringDeg, theirPull } from "../src/lab/wormhole.js";

const D = Math.PI / 180;
test("3D keeps the 20° ring", () => assert.ok(Math.abs(ringDeg(1) - 20) < 1e-6));
test("all dimensions pull equally at 10°", () => {
  for (const n of THEIR_SPACES) assert.ok(Math.abs(theirPull(10 * D, 1, n) - theirPull(10 * D, 1, 3)) < 1e-12);
});
test("small angles fall as 1/distance^(n-2)", () => {
  for (const n of THEIR_SPACES) assert.ok(Math.abs(theirPull(0.001, 1, n) / theirPull(0.002, 1, n) - 2 ** (n - 2)) < 1e-4);
});
test("the ring changes with dimension", () => {
  assert.ok(ringDeg(1, 5) < ringDeg(1, 4) && ringDeg(1, 4) < 20 && ringDeg(1, 2) > 39);
  assert.equal(Math.round(ringDeg(0, 4)), 0);
});
