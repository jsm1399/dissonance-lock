import { test } from "node:test";
import assert from "node:assert/strict";
import { skyAngle } from "../src/lab/approach.js";
import { fallRadius, fallSky, fallTime } from "../src/lab/fall.js";

test("at the moment of release the view equals the hovering view", () => {
  for (const th of [1, 2, 2.8]) assert.ok(Math.abs(fallSky(8, 8, th)! - skyAngle(8, th)!) < 0.01);
});
test("crossing the horizon from far away, the black disc has the known 42.1 degree radius", () => {
  const edge = 42.1 * Math.PI / 180;
  assert.equal(fallSky(2, 1e9, edge - 0.02), null);
  assert.notEqual(fallSky(2, 1e9, edge + 0.02), null);
});
test("inside the horizon the sky is still visible behind, and time is finite", () => {
  assert.notEqual(fallSky(1, 20, Math.PI), null);
  assert.equal(fallSky(1, 20, 0), null);
  assert.ok(Math.abs(fallRadius(20, Math.PI)) < 1e-9);
  assert.ok(Math.abs(fallTime(20, Math.PI) - Math.PI * Math.sqrt(1000)) < 1e-9);
});
