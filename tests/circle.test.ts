import { test } from "node:test";
import assert from "node:assert/strict";
import { circle, look } from "../src/lab/horizon.js";

test("dragging slides the sky behind the black hole with the hand", () => {
  look.x = 0; look.y = 0; look.perPx = 0.5;
  circle(10, -4);
  assert.deepEqual([look.x, look.y], [-5, 2]);
});
