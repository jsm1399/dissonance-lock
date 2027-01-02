import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../src/lab/habitat.js";
import { found, tide, tick } from "../src/lab/deep.js";
import { wake } from "../src/lab/born.js";

test("the born mind foresees better than never learning, keeps energy finite, and leaves what it learned", () => {
  let hit = 0, blind = 0;
  for (const s of [1, 7, 99, 1234, 5, 42]) {
    const w = createWorld(s), d = found(w, 0), m = (d.mind = wake(d));
    tide(w, d, 900_000);
    console.log(s, { trials: m.trials, hit: m.hit, blind: m.blind, life: m.life });
    hit += m.hit; blind += m.blind;
    assert.ok(Math.abs(d.pool + d.motes.length * 4 + d.laws.reduce((n, a) => n + a.e, 0) + m.e - 800) < 1e-6);
    const life = m.life, kinds = Object.keys(m.lore).length;
    m.e = 0; tick(w, d);
    assert.equal(m.life, life + 1);
    assert.ok(kinds > 0 && Object.keys(m.lore).length === kinds && Object.keys(m.own).length === 0);
  }
  assert.ok(hit > blind, `${hit} vs ${blind}`);
});
