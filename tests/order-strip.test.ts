import test from "node:test";
import assert from "node:assert/strict";
import { asTrial, placeProbe } from "../src/lab/forge.js";
import { newLab, orderAt } from "../src/lab/lab.js";
import { shelf } from "../src/lab/shelf.js";

test("order strip reads any time without moving the clock; Outrun's start probe is never in order", () => {
  const t = asTrial(shelf()[2].trial), lab = newLab(t.world(0));
  lab.t = 3; placeProbe(lab, t.probe!);
  assert.equal(orderAt(lab, t.t), 2);
  assert.equal(lab.t, 3);
  for (let s = 1; s < 240; s += 2) assert.notEqual(orderAt(lab, s), 1, `t ${s}`);
});
