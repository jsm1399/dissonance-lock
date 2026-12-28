import { test } from "node:test";
import assert from "node:assert/strict";
import { tally, times } from "../src/lab/both.js";
import { survivors } from "../src/lab/every.js";
import { survivors as clusters } from "../src/lab/cluster.js";

test("the dial agrees with the fixed screens", () => {
  assert.deepEqual(tally(1), [survivors(2, 1, 0), clusters(2)]);
  assert.equal(tally(times(4))[0], survivors(2, 3, 0));
});
