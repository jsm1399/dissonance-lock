import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeUniverse, encodeUniverse } from "../src/lab/universe.js";

test("a universe link round-trips and rejects nonsense", () => {
  const u = { law: 1, space: 2, speed: 103, part: 520, at: 200, yaw: -340, pitch: 1500, back: true };
  assert.deepEqual(decodeUniverse(encodeUniverse(u)), u);
  for (const bad of ["", "1.0.0.0.0.0.0.0", "1.4.0.0.0.0.0.0.0", "1.0.0.20.0.0.0.0.0", "2.0.0.0.0.0.0.0.0"]) assert.equal(decodeUniverse(bad), null);
});
