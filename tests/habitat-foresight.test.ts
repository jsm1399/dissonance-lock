import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, keep, postsOf, rewind, step, type World } from "../src/lab/habitat.js";

function play(seed: number, move: boolean): World {
  let w = createWorld(seed);
  const past: World[] = [];
  const run = (s: number): void => { for (let i = 0; i < s * 60; i++) { step(w, 1 / 60); keep(past, w); } };
  run(40);
  if (move) { const p = postsOf(w)[0]!; p.x = p.x < 500 ? p.x + 220 : p.x - 220; }
  run(8);
  w = rewind(w, past)!;
  run(30);
  return w;
}
test("a mind foretells from early signals, and an unchanged branch bears it out", () => {
  for (const seed of [7, 99, 4321]) {
    const w = play(seed, false);
    assert.ok(w.minds.some((m) => m.ahead?.got === true), `${seed}`);
    assert.ok(w.minds.every((m) => !m.forks), `${seed}`);
  }
});
test("when the new branch differs, the mind is wrong and learns that a heard future need not happen", () => {
  for (const seed of [7, 99, 4321]) assert.ok(play(seed, true).minds.some((m) => m.forks && m.log.length > 0), `${seed}`);
});
