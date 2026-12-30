import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, postsOf, step, tell, WAIT, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let t = 0; t < s; t += 0.05) step(w, 0.05); };
const said = (w: World, text: string): boolean => w.minds.some((m) => m.log.some((e) => e.text === text));
/** two separate deeds no mind can do: two posts carried elsewhere, a while apart */
function acted(): World {
  const w = createWorld(3);
  run(w, 30);
  Object.assign(postsOf(w)[0]!, { x: 300, y: 130 });
  run(w, 15);
  Object.assign(postsOf(w)[1]!, { x: 700, y: 480 });
  run(w, 6);
  return w;
}

test("an untouched world raises no suspicion of anyone", () => {
  const w = createWorld(3);
  run(w, 200);
  assert.ok(w.minds.every((m) => m.asked === undefined && !m.knows && !m.signs?.length));
});
test("two deeds make a mind ask for a sign, and silence makes it doubt", () => {
  const w = acted();
  assert.ok(w.minds.some((m) => m.asked !== undefined));
  run(w, WAIT + 1);
  assert.ok(said(w, "no answer. Perhaps I imagined it"));
  assert.ok(w.minds.every((m) => !m.knows));
});
test("a sign given in time convinces it", () => {
  const w = acted();
  tell(w, 450, 320, 120);
  run(w, 8);
  assert.ok(w.minds.some((m) => m.knows));
});
