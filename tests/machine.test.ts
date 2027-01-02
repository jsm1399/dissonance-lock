import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../src/lab/habitat.js";
import { found, tick } from "../src/lab/deep.js";
import { wake } from "../src/lab/born.js";

test("a mind bonds living laws into a machine that tells it what its twin cannot know", () => {
  let right = 0, wrong = 0, built = 0;
  for (const s of [1, 7, 99, 1234, 5, 42]) {
    const w = createWorld(s), d = found(w, 0), m = (d.mind = wake(d));
    let first = 0, told = 0, lied = 0, r = 0, f = 0, breaks = 0;
    for (let i = 0; i < 3600; i++) {
      tick(w, d);
      const k = m.mach!;
      if (k.bound && !first) first = d.t;
      if (k.right > r) told++; if (k.wrong > f) lied++;
      r = k.right; f = k.wrong; breaks = k.broke;
      assert.ok(Math.abs(d.pool + d.motes.length * 4 + d.laws.reduce((n, a) => n + a.e, 0) + m.e - 800) < 1e-6);
    }
    console.log(s, { first, told, lied, breaks });
    right += told; wrong += lied; if (first) built++;
  }
  const w = createWorld(7), d = found(w, 0), m = (d.mind = wake(d));
  for (let i = 0; i < 400; i++) { tick(w, d); m.mach!.wait = Infinity; }
  assert.equal(m.mach!.right + m.mach!.wrong, 0); // the twin with no machine is told nothing
  assert.equal(built, 6);
  assert.ok(right > wrong && right > 0, `${right} vs ${wrong}`);
});
