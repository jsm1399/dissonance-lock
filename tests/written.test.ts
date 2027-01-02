import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step } from "../src/lab/habitat.js";
import { begin, read, take, STUDY } from "../src/lab/written.js";

const run = (seed: number) => {
  const w = createWorld(seed); begin(w);
  const first = w.scribe!.site.law.map(read).join();
  for (let i = 0; i < 2400 && !["out", "gone"].includes(w.scribe!.stage); i++) step(w, 0.05);
  return { w, first };
};
const many = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(run);
test("minds write different laws", () => assert.ok(new Set(many.map((r) => r.first)).size > 4));
test("most are kept and carried out within a minute", () => {
  const out = many.filter((r) => r.w.scribe!.stage === "out");
  assert.ok(out.length >= 8, `${out.length}`);
  assert.ok(out.every((r) => r.w.t < 70), out.map((r) => r.w.t.toFixed(0)).join());
});
test("you can take a kept law and set it down elsewhere", () => {
  const { w } = many.find((r) => r.w.scribe!.stage === "out")!, q = w.scribe!;
  w.you = { x: q.site.x, y: q.site.y, w: 0 }; take(w); assert.equal(q.stage, "held");
  w.you = { x: STUDY[0], y: 200, w: 0 }; take(w);
  assert.equal(q.stage, "out"); assert.equal(q.site.y, 200);
});
