import { test } from "node:test";
import assert from "node:assert/strict";
import { agree, createWorld, keep, rewind, step, tell, trustIn, YOU, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 20; i++) step(w, 0.05); };
const darkened = (seed: number, curious: boolean): World => {
  const w = createWorld(seed);
  w.curious = curious;
  run(w, 30);
  w.dark = true;
  run(w, 20);
  w.speed = 180;
  run(w, 60);
  return w;
};

test("in the dark, only minds that test find the new law", () => {
  for (let seed = 1; seed <= 10; seed++) {
    assert.ok(darkened(seed, true).minds.slice(0, 2).every((m) => agree(m.belief!, 180) && m.tests! > 0), `seed ${seed}`);
    assert.ok(darkened(seed, false).minds.every((m) => !agree(m.belief!, 180)), `seed ${seed}`);
  }
});

test("a lie told in the dark is checked by echo", () => {
  const w = createWorld(3);
  w.curious = true;
  run(w, 30);
  w.dark = true;
  run(w, 14);
  w.minds.forEach((m) => { delete m.probe; m.felt = w.t - 7; m.tested = w.t; });
  tell(w, w.minds[0]!.x + 5, w.minds[0]!.y, 270);
  run(w, 40);
  const m = w.minds[0]!;
  assert.ok(agree(m.belief!, 120));
  assert.ok(trustIn(m, YOU) < 0.5);
});

test("after a rewind an erased echo can arrive before its call", () => {
  let torn = 0;
  for (let seed = 1; seed <= 20; seed++) {
    let w = createWorld(seed);
    w.curious = true;
    w.speed = 80;
    w.dark = true;
    const past: World[] = [];
    for (let i = 0; i < 800; i++) { step(w, 0.05); keep(past, w); }
    w = rewind(w, past)!;
    run(w, 20);
    if (w.minds.some((m) => m.log.some((e) => e.text.includes("before I call")))) torn++;
  }
  assert.ok(torn > 0, "no erased echo landed early");
});
