import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeAll, headline } from "../src/lab/whole.js";
import { miss, survivors } from "../src/lab/cluster.js";
import { OURS } from "../src/lab/yours.js";

test("a fitted halo is never counted as a pass", () => {
  const [g, c, m] = judgeAll(OURS);
  assert.equal(g.word, "NOT JUDGED");
  assert.equal(c.state, "pass");
  assert.equal(m.state, "pass");
});
test("dark matter amount scales the added part; the cosmic share is unchanged", () => {
  assert.equal(survivors(1), 11);
  assert.ok(Math.abs(miss(0, 1, 0) - miss(0, 0)) < 1e-9);
});
test("changed law: galaxies turn on doubt, clusters break, Mercury holds", () => {
  const cards = judgeAll({ ...OURS, held: 2 });
  assert.deepEqual(cards.map((k) => k.state), ["open", "fail", "pass"]);
  assert.equal(headline(cards), "YOUR UNIVERSE BREAKS ON 1 OF 3");
});
test("a whole other dimension is not judged on galaxies or clusters", () => {
  const cards = judgeAll({ ...OURS, pull: 11 });
  assert.deepEqual(cards.map((k) => k.word), ["NOT JUDGED", "NOT JUDGED", "BREAKS"]);
});
