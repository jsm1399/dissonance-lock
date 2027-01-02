import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../src/lab/habitat.js";
import { found, tick } from "../src/lab/deep.js";
import { wake } from "../src/lab/born.js";
import { meetAnew } from "../src/lab/contact.js";

function run(seed: number, scrambled: boolean) {
  const w = createWorld(seed), d = found(w, 0), m = (d.mind = wake(d));
  const c = (d.contact = meetAnew());
  c.scrambled = scrambled;
  for (let i = 0; i < 9600; i++) {
    tick(w, d);
    assert.ok(Math.abs(d.pool + d.motes.length * 4 + d.laws.reduce((n, a) => n + a.e, 0) + m.e - 800) < 1e-6);
  }
  const rate = (k: number) => c.log.reduce((n, r) => n + r[k]!, 0) / c.log.length;
  return { meetings: c.log.length, found: rate(0), met: rate(1), lives: m.life };
}
test("signs with no given meaning come to steer both minds; scrambled signs do not", () => {
  let talk = 0, noise = 0;
  for (const s of [1, 7, 99, 1234, 5, 42]) {
    const a = run(s, false), b = run(s, true);
    console.log(s, a, b);
    talk += a.found + a.met; noise += b.found + b.met;
  }
  assert.ok(talk / 12 > 0.9, `talk ${talk / 12}`);
  assert.ok(noise / 12 < 0.45, `noise ${noise / 12}`);
});
