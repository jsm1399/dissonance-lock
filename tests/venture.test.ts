import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, send, step } from "../src/lab/habitat.js";

test("a mind follows the walker out of sight and others judge its tale", () => {
  const w = createWorld(1);
  w.dark = true;
  const [a, b, c] = w.minds as [typeof w.minds[0], typeof w.minds[0], typeof w.minds[0]];
  [[200, 200], [330, 150], [780, 540]].forEach(([x, y], i) => Object.assign(w.minds[i]!, { x, y }));
  a.belief = w.speed;
  const run = (s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };
  w.you = { x: 200, y: 240, w: 0 }; run(0.1);
  w.you.w = 180; run(0.1);
  send(w, 200, 240, true); w.pulses[w.pulses.length - 1]!.w = 180;
  run(8);
  assert.ok(a.trip && a.w! > 120 && a.w! < 240);
  for (let i = 0; i < 600 && a.trip; i++) step(w, 0.05);
  c.trust = [0.3];
  run(12);
  assert.equal(a.trip, undefined);
  assert.ok(a.log.some((l) => /deep I saw the walker/.test(l.text)));
  assert.ok(b.depth4, "saw it leave, so believes");
  assert.ok(c.doubted, "saw nothing, so doubts");
});
