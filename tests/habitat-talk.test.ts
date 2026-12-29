import test from "node:test";
import assert from "node:assert/strict";
import { TRUSTED, YOU, createWorld, observe, step, tell, trustIn, type World } from "../src/lab/habitat.js";

const run = (w: World, s: number): void => { for (let i = 0; i < s * 60; i++) step(w, 1 / 60); };
const darkened = (seed: number): World => {
  const w = createWorld(seed);
  run(w, 40);
  w.dark = true;
  run(w, 30);
  return w;
};

test("minds hear each other, and honest talk is trusted", () => {
  const w = createWorld(7);
  run(w, 60);
  w.minds.forEach((m, i) => {
    for (const j of [0, 1, 2]) if (i !== j) assert.ok(m.news?.[j], `${m.name} never heard ${j}`);
    assert.ok([0, 1, 2].some((j) => j !== i && trustIn(m, j) >= TRUSTED));
  });
});

test("words cannot be timed: they are not observations", () => {
  const w = createWorld(7);
  w.dark = true;
  tell(w, 450, 320, 270);
  run(w, 20);
  assert.ok(w.minds.every((m) => m.count === 0));
});

test("in the dark a changed law goes unnoticed", () => {
  const w = darkened(7);
  w.speed = 270;
  run(w, 30);
  assert.ok(w.minds.every((m) => Math.abs(m.belief! - 120) < 12));
});

test("a lie told in the dark is believed, then found out, and not believed again", () => {
  for (const seed of [7, 99, 4321]) {
    const w = darkened(seed);
    tell(w, 450, 320, 270);
    run(w, 14);
    for (const m of w.minds) assert.equal(m.belief, 270, `${seed} ${m.name} ${m.belief}`);
    w.dark = false;
    run(w, 40);
    for (const m of w.minds) {
      assert.ok(Math.abs(m.belief! - 120) < 12, `${seed} ${m.name} ${m.belief}`);
      assert.ok(trustIn(m, YOU) < TRUSTED, `${seed} ${m.name} still trusts`);
    }
    w.dark = true;
    run(w, 30);
    tell(w, 450, 320, 270);
    run(w, 20);
    for (const m of w.minds) assert.ok(Math.abs(m.belief! - 120) < 12, `${seed} ${m.name} fooled twice`);
  }
});

test("a mind that doubts you can still take your lie from another mind", () => {
  const w = darkened(7);
  w.minds[1]!.trust = [1, 0.5, 1, 0];
  tell(w, 450, 320, 270);
  run(w, 25);
  const m = w.minds[1]!;
  assert.equal(m.belief, 270);
  assert.ok(m.teller === 0 || m.teller === 2);
});

test("news older than what a mind already knows does not move it", () => {
  const w = createWorld(3), m = w.minds[0]!;
  w.t = 10;
  observe(w, m, 120);
  m.news = [null, { v: 270, asOf: 5, judged: true }, null, null];
  w.t = 40;
  w.dark = true;
  w.next = 1e9;
  step(w, 1 / 60);
  assert.equal(m.belief, 120);
});

test("one odd arrival backed by fresher trusted news is enough", () => {
  const w = createWorld(3), m = w.minds[0]!;
  w.t = 10;
  observe(w, m, 120);
  m.news = [null, { v: 180, asOf: 11, judged: false }, null, null];
  w.t = 12;
  observe(w, m, 180);
  assert.equal(m.belief, 180);
});

test("a world saved before the minds could talk still runs", () => {
  const w = createWorld(7);
  run(w, 20);
  for (const m of w.minds) { delete m.trust; delete m.news; delete m.felt; delete m.dated; delete m.said; delete m.saidAt; }
  w.pulses = w.pulses.filter((p) => !p.talk);
  run(w, 30);
  assert.ok(w.minds.every((m) => Math.abs(m.belief! - 120) < 12 && m.news));
});
