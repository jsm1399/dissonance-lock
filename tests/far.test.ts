import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../src/lab/habitat.js";
import { found, tick } from "../src/lab/deep.js";
import { wake } from "../src/lab/born.js";

function run(seed: number, flat: boolean) {
  const w = createWorld(seed), d = found(w, 0), m = (d.mind = wake(d));
  m.flat = flat;
  for (let i = 0; i < 1600; i++) {
    tick(w, d);
    assert.ok(Math.abs(d.pool + d.motes.length * 4 + d.laws.reduce((n, a) => n + a.e, 0) + m.e - 800) < 1e-6);
  }
  return d.far!;
}
test("a limb in the fourth direction foretells the breach; a flat twin cannot and is bitten more", () => {
  let right = 0, wrong = 0, bitten = 0, twin = 0;
  for (const s of [1, 7, 99, 1234, 5, 42]) {
    const a = run(s, false), b = run(s, true);
    console.log(s, { right: a.right, wrong: a.wrong, unseen: a.unseen, bitten: a.bitten, flatBitten: b.bitten });
    assert.equal(b.right + b.wrong, 0);
    right += a.right; wrong += a.wrong; bitten += a.bitten; twin += b.bitten;
  }
  assert.ok(right > wrong, `${right} vs ${wrong}`);
  assert.ok(bitten < twin, `${bitten} vs ${twin}`);
});
