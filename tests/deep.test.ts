import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../src/lab/habitat.js";
import { found, tide, type Deep } from "../src/lab/deep.js";

const energy = (d: Deep): number => d.pool + d.motes.length * 4 + d.laws.reduce((s, a) => s + a.e, 0);

test("laws live on a finite supply, breed altered copies, fade, and move on while away", () => {
  for (const s of [1, 7, 99, 1234]) {
    const w = createWorld(s);
    const d = found(w, 0);
    tide(w, d, 60_000);
    const early = { born: d.born, died: d.died, n: d.laws.length };
    tide(w, d, 900_000);
    console.log(s, early, { born: d.born, died: d.died, n: d.laws.length, gen: Math.max(...d.laws.map((a) => a.gen)) });
    assert.ok(Math.abs(energy(d) - 800) < 1e-6);
    assert.ok(d.born > 0 && d.died > 0 && d.laws.length > 0 && d.laws.length <= 24);
  }
});
