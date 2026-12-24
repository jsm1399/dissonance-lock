import test from "node:test";
import assert from "node:assert/strict";
import { body, brightness, images, lightCurve } from "../src/lab/skyplanet.js";
import { orbit } from "../src/lab/orbit.js";

const path = orbit(3, 1).path;
test("no bending, no change", () => { for (const v of lightCurve(path, 0, 3)) assert.ok(Math.abs(v - 1) < 0.02, String(v)); });
test("our law matches the point-lens curve surveys fit", () => {
  const back = body(path, 0.05), ring = images({ ...back, beta: 1e-5 }, 1, 3)[0]!;
  const u = back.beta / ring, want = (u * u + 2) / (u * Math.sqrt(u * u + 4));
  const got = brightness({ ...back, rad: back.beta / 8 }, 1, 3);
  assert.ok(Math.abs(got / want - 1) < 0.06, `${got} ${want}`);
});
test("ours never dims, 4D does", () => {
  assert.ok(Math.min(...lightCurve(path, 1, 3)) > 0.97);
  assert.ok(Math.min(...lightCurve(path, 1, 4)) < 0.95);
});
