import test from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../src/lab/stages.js";
test("all seven stages say what is measured, calculated, invented and left out", () => {
  assert.equal(STAGES.length, 7);
  for (const s of STAGES) assert.ok(s.length === 5 && s.every((t) => t.length > 5));
});
