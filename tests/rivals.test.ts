import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step, keep, rewind, type World } from "../src/lab/habitat.js";
import { kindle, belief, type Duel } from "../src/lab/rivals.js";

function settle(law: Duel["law"]) {
  let w: World = createWorld(); const past: World[] = [];
  kindle(w, law); w.you = { x: 450, y: 550, w: 0 };
  const run = (s: number) => { for (let i = 0; i < s * 20; i++) { step(w, 0.05); keep(past, w); } };
  let tests = 0;
  for (let n = 0; n < 900 && w.duel!.stage !== "done"; n++) {
    run(0.5);
    const d = w.duel!;
    if (law === "call" && d.stage === "watch") w.called = { x: 385, y: 480, w: 0, t0: w.t };
    if (d.stage === "test" && d.say.includes("Call now")) w.called = { x: 385, y: 480, w: 0, t0: w.t };
    if (d.stage === "ask" && (w.energy ?? 100) >= 50) {
      const m = w.minds[1]!; w.you = { x: m.x, y: m.y, w: 0 };
      const back = rewind(w, past); if (back) { back.you = w.you; w = back; tests++; }
    }
  }
  return { d: w.duel!, tests };
}
for (const law of ["weight", "near", "call"] as const) test(`rivals settle on the ${law} law by testing`, () => {
  const { d, tests } = settle(law);
  assert.equal(d.stage, "done"); assert.ok(tests >= 1);
  assert.equal(belief(d, 0), law); assert.equal(belief(d, 1), law);
});
