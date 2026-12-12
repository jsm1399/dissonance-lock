import test from "node:test";
import assert from "node:assert/strict";
import { newLab, orderAt, orderAtPos } from "../src/lab/lab.js";
import { TRIALS, judgeTrial } from "../src/lab/trials.js";

test("order map sample matches the probe reading and leaves the lab alone", () => {
  const l = newLab(); l.t = 40;
  const before = l.probe;
  assert.equal(orderAtPos(l, l.probe), orderAt(l, 40));
  orderAtPos(l, [10, 90]);
  assert.equal(l.probe, before);
  assert.equal(l.t, 40);
});

test("a probe trial cannot be cleared by scrubbing to a kinder time", () => {
  const tr = TRIALS.find((t) => t.id === "order")!;
  const l = newLab(tr.world());
  l.probe = [45, 45]; l.t = 140;
  assert.equal(tr.check(l).ok, true, "the old loophole exists");
  const at = l.t;
  assert.equal(judgeTrial(tr, l).ok, false);
  assert.equal(l.t, at);
});
