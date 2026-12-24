import { test } from "node:test";
import assert from "node:assert/strict";
import { ringDeg, theirSky } from "../src/lab/wormhole.js";

test("their gravity sets the ring", () => {
  assert.ok(Math.abs(ringDeg(1) - 20) < 1e-6);
  assert.ok(ringDeg(2) > ringDeg(1) && ringDeg(1) > ringDeg(0.5));
  assert.ok(ringDeg(0) < 1e-6);
  const gold = [255, 205, 95];
  for (const f of [0.5, 1, 2]) assert.deepEqual(theirSky(180, ringDeg(f), f), gold);
  assert.deepEqual(theirSky(180, 0, 0), gold);
});
