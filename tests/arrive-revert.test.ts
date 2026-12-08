import test from "node:test";
import assert from "node:assert/strict";
import { buildTree, decodeWorld, defaultWorld, encodeWorld, validate } from "../src/lab/world.js";
import { limitAt, LAWFUL } from "../src/core/laws/index.js";
test("reverted TIME change: clocks switch only inside the window, and links keep it", () => {
  for (const time of ["global", "local"] as const) {
    const w = defaultWorld();
    if (time === "local") w.laws = { ...LAWFUL, time: "global" };
    w.arrive = { t: 20, until: 50, time };
    assert.deepEqual(validate(w), []);
    const t = buildTree(w), rate = (q: number) => t.rateToRoot(t.get("d1"), q);
    // d1: rate 3, drifting to 1.5 at t30
    if (time === "global") assert.deepEqual([rate(10), rate(25), rate(40), rate(60)], [3, 1, 1, 1.5]);
    else assert.deepEqual([rate(10), rate(25), rate(40), rate(60)], [1, 3, 1.5, 1]);
    assert.deepEqual(decodeWorld(encodeWorld(w))?.arrive, w.arrive);
  }
  assert.equal(limitAt(LAWFUL, { t: 20, until: 50, limit: 2 }, 60), undefined);
  const bad = defaultWorld(); bad.arrive = { t: 20, until: 20, time: "global" };
  assert.ok(validate(bad).length > 0);
});
