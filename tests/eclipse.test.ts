import test from "node:test";
import assert from "node:assert/strict";
import { PLATES, plateAllows } from "../src/lab/eclipse.js";
import { encodeSun, decodeSun } from "../src/lab/sun.js";

test("our universe passes every plate; no-space-curvature fails two", () => {
  assert.deepEqual(PLATES.map((p) => plateAllows(p, 1)), [true, true, true]);
  assert.deepEqual(PLATES.map((p) => plateAllows(p, 0)), [false, true, false]);
});
test("sky view survives the link", () => {
  const s = decodeSun("21110w5e")!;
  assert.equal(s.sky, true);
  assert.equal(encodeSun(s.now, s.pinned, s.warp!, s.sky), "21110w5e");
});
