import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step } from "../src/lab/habitat.js";
import { kindle } from "../src/lab/rivals.js";

const run = (law: "self" | "weight" | "near") => {
  const w = createWorld(1); kindle(w, law);
  for (let i = 0; i < 2000 && !(w.room && w.room.done >= 0); i++) step(w, 0.05);
  return w;
};
for (const law of ["self", "weight", "near"] as const) test(`a room opens and is tested: ${law}`, () => {
  const w = run(law);
  assert.ok(w.room && w.room.done >= 0, JSON.stringify(w.duel));
  assert.match(w.room.say, /Not proved out here/);
  console.log(law, w.t.toFixed(0), w.room.mute, w.room.say);
});
