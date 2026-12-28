import { test } from "node:test";
import assert from "node:assert/strict";
import { CLUSTERS, RULES, miss, path, pull, survivors, typical } from "../src/lab/cluster.js";

test("12 clusters from the published table", () => {
  assert.equal(CLUSTERS.length, 12);
  assert.ok(Math.abs(CLUSTERS.reduce((a, c) => a + c[3], 0) / 12 - 0.142) < 0.003);
});
test("visible matter alone misses every cluster and changed law gives more pull", () => {
  assert.equal(survivors(0, 20), 0);
  CLUSTERS.forEach((_, i) => assert.ok(pull(i, 2, 1) > pull(i, 0, 1) && miss(i, 2) < miss(i, 0)));
});
test("gas stays on the ring at the measured pull and flies out when the pull is weak", () => {
  const end = (r: number): number => Math.hypot(...path(0, r).at(-1)!);
  assert.ok(end(0) > 5);
  assert.ok(Math.abs(Math.hypot(...path(0, 1).at(-1)!) - 1) < 0.3);
});
test("report", () => console.log(RULES.map((n, r) => [n, survivors(r, 5), survivors(r), survivors(r, 20), typical(r).toFixed(1)].join(" | ")).join("\n")));
