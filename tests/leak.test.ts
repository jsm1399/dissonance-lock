import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, weaker, openLeak } from "../src/lab/leak.js";

test("four dimensions pass, five leaking everywhere fail", () => {
  const ours = judge({ dims: 4, start: 0, sharp: 1 });
  assert.equal(ours.galaxy.toFixed(1), "41.2");
  assert.equal(ours.sounds, ours.galaxy);
  assert.ok(ours.passes && judge({ dims: 4, start: 0, sharp: 1 }, 1).passes);
  assert.ok(judge({ dims: 4.1, start: 0, sharp: 1 }).passes);
  for (const dims of [4.2, 5, 6, 7]) assert.ok(!judge({ dims, start: 0, sharp: 1 }).passes, `${dims}`);
});

test("leaking that starts far away hides extra dimensions", () => {
  assert.ok(!judge({ dims: 5, start: 100, sharp: 1 }).passes);
  assert.ok(judge({ dims: 5, start: 1000, sharp: 1 }).passes);
  assert.ok(judge({ dims: 5, start: 20, sharp: 10 }).passes);
  assert.ok(Math.abs(weaker(1e-9, { dims: 7, start: 100, sharp: 1 }) - 1) < 1e-6);
  assert.equal(weaker(0, { dims: 7, start: 0, sharp: 1 }), 1);
  assert.equal(typeof openLeak, "function");
});
