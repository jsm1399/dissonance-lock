import { test } from "node:test";
import assert from "node:assert/strict";
import { SPARC } from "../src/lab/sparc-data.js";
import { GALAXIES, judged, seen, speed, score, fitted, halo, survivors, world, under, chosen, LINE } from "../src/lab/every.js";
import { verdict, DWARF } from "../src/lab/galaxy.js";

const ddo = GALAXIES.find((g) => g.name === "DDO154")!;
test("the published cuts leave 153 galaxies, 147 with points good enough to judge", () => {
  assert.equal(SPARC.length, 153);
  assert.equal(GALAXIES.length, 147); // six have no point better than 10%
  assert.equal(GALAXIES.reduce((a, g) => a + g.rows.filter(judged).length, 0), 2696); // 2696 points in 147 galaxies, as in arXiv 2303.11314; McGaugh 2016 prints 2693
  assert.ok(GALAXIES.every((g) => g.rows.some(judged) && !["NGC2366", "NGC4214"].includes(g.name)));
});
test("DDO 154 here agrees with the hand-checked world at the same star weight", () => {
  for (const p of ddo.rows) assert.ok(Math.abs(seen(ddo, p[0], 1) - DWARF.speed(p[0], 0, 1, 1) ** 2) < 1e-6);
});
test("the fitted halo beats a halo nudged away from it", () => {
  const h = fitted(ddo, 0), cost = (v: number): number => ddo.rows.filter(judged).reduce((a, p) => a + (Math.sqrt(seen(ddo, p[0], 0) + halo(p[0], [v, h[1]])) / p[1] - 1) ** 2, 0);
  assert.ok(cost(h[0]) <= cost(h[0] * 1.02) && cost(h[0]) <= cost(h[0] * 0.98));
});
test("survivor counts rise with a looser line, and every speed is a number", () => {
  for (const held of [0, 1, 2]) {
    assert.ok(survivors(held, 1, 0, 5) <= survivors(held, 1, 0) && survivors(held, 1, 0) <= survivors(held, 1, 0, 20));
    for (const g of GALAXIES) assert.ok(Number.isFinite(score(g, held, 1, 0).rms), `${g.name} ${held}`);
  }
  assert.ok(survivors(1, 1, 0) > survivors(2, 1, 0) && survivors(2, 1, 0) > survivors(0, 1, 0));
  assert.match(chosen(1), /^294 /);
  assert.deepEqual([0, 1, 2].map((h) => survivors(h, 1, 0)), [0, 140, 54]);
});
test("each galaxy is a world with its own verdict, and the field knows what is clicked", () => {
  for (const g of GALAXIES) {
    const w = world(g), v = verdict(2, 1, w);
    assert.equal(v.state === "fail", score(g, 2, 1, 0).rms > LINE);
    assert.ok(w.bins.every((r) => r > 0) && w.stars.every(([b]) => b >= 0 && b <= 40) && w.rate > 0);
    assert.ok(Number.isFinite(speed(g, w.to, 2, 1, 0)));
  }
  assert.equal(under(5, 50), 0); assert.equal(under(955, 50), 16); assert.equal(under(955, 510), -1); assert.equal(under(150, 510), 138); assert.equal(under(10, 10), -1);
});
