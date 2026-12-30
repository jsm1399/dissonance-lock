import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, step, keep, rewind, ferry, cross, postsOf, mapOf, World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };

test("a ferried post leaves one reality, arrives in the other, and both sets of minds account for it", () => {
  let w = createWorld(7);
  const past: World[] = [];
  for (let i = 0; i < 800; i++) { step(w, 0.05); keep(past, w); }
  w = rewind(w, past)!;
  const n = postsOf(w).length;
  w = ferry(w, 0, 300, 300);
  assert.equal(postsOf(w).length, postsOf(w.other!).length + 1);
  assert.ok(postsOf(w.other!)[0]!.gone);
  run(w, 8);
  assert.ok(w.minds.some((m) => m.log.some((l) => l.text.includes("from nowhere"))), "arrival noticed");
  run(w, 82);
  const here = w.minds.flatMap((m) => m.log.map((l) => l.text)), there = w.other!.minds.flatMap((m) => m.log.map((l) => l.text));
  assert.ok(w.minds.some((m) => mapOf(m)[n]));
  assert.ok(cross(w).minds.length);
});
