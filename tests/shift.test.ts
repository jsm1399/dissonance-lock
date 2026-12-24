import test from "node:test";
import assert from "node:assert/strict";
import { seen, shift } from "../src/lab/fall.js";

test("frequency shift: hover, release, horizon", () => {
  assert.ok(Math.abs(shift(4, null, 0) - Math.SQRT2) < 1e-12);
  assert.ok(Math.abs(shift(4, 4, 1) - Math.SQRT2) < 1e-12);
  assert.ok(Math.abs(shift(2, 1e9, Math.PI) - 0.5) < 1e-6);
});
test("blueshift turns a star blue, redshift dims it red", () => {
  const blue = seen([255, 225, 170], 3, 5800), red = seen([255, 225, 170], 0.5, 5800);
  assert.ok(blue[2] > blue[0]);
  assert.ok(red[0] > red[2] && red[0] < 200);
});
