import { test } from "node:test";
import assert from "node:assert/strict";
import { PULLS, OUR_PULL, E, AXIS, LAPS, EINSTEIN, extra, passes, path, swing, scale, drawn, kepler, verdict, ALLOWED } from "../src/lab/mercury.js";

const ARCSEC = 206264.806;
test("Einstein's formula on these orbit numbers gives the paper's 42.98", () => {
  const lap = 6 * Math.PI * 1.32712440018e20 / (299792458 ** 2 * AXIS * (1 - E * E));
  assert.ok(Math.abs(lap * LAPS * ARCSEC - EINSTEIN) < 0.02);
});
test("the small-change formula agrees with an orbit computed step by step", () => {
  for (const eps of [1e-3, -1e-3]) {
    const formula = extra(eps) / LAPS / ARCSEC;
    assert.ok(Math.abs(swing(path(eps, 2)) / formula - 1) < 0.02, `${swing(path(eps, 2))} against ${formula}`);
  }
  assert.ok(Math.abs(swing(path(0, 2))) < 1e-4);
});
test("Mercury pins the pull to 3 dimensions within about a part in 10^11", () => {
  const ok = PULLS.map((_, i) => passes(i));
  assert.deepEqual(PULLS.filter((_, i) => ok[i]).map((p) => p[1]), [-1e-12, 0, 1e-12, 1e-11]);
  assert.ok(extra(1e-11) < ALLOWED && extra(1.2e-11) > ALLOWED);
  assert.equal(PULLS[OUR_PULL]![1], 0);
});
test("in 4D Mercury falls; in 2D it stays bound but swings", () => {
  assert.ok(path(1, 3).fell);
  const flat = path(-1, 6);
  assert.ok(!flat.fell && Math.abs(swing(flat)) > 1);
  assert.equal(verdict(PULLS.length - 1).word, "MERCURY FALLS");
  assert.equal(verdict(0).state, "fail");
});
test("the drawn drift is visible and never shrunk", () => {
  PULLS.forEach((p, i) => {
    if (Math.abs(p[1]) === 1) return;
    const s = scale(i), end = Math.abs(drawn(Math.max(Math.abs(extra(p[1])), ALLOWED), s.years, s.magnify));
    assert.ok(s.magnify >= 1 && end > 0.5 && end < 1.6, `${p[0]} ${end}`);
  });
});
test("the ellipse starts at its closest point and reaches its farthest half a lap on", () => {
  assert.ok(Math.abs(kepler(0)[0] - (1 - E)) < 1e-9 && Math.abs(kepler(Math.PI)[0] + 1 + E) < 1e-9);
});
