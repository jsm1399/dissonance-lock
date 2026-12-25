import test from "node:test";
import assert from "node:assert/strict";
import { decodeRide, encodeRide } from "../src/lab/universe.js";
test("a ride link round-trips and rejects bad codes", () => {
  const r = { law: 1, space: 2, speed: 103, phase: 250, yaw: -900, pitch: 300, ours: true };
  assert.deepEqual(decodeRide(encodeRide(r)), r);
  assert.equal(decodeRide("1.9.0.103.0.0.0.0"), null);
});
