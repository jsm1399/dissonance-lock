import { test } from "node:test";
import assert from "node:assert/strict";
import { GALAXIES, LINE, scores } from "../src/lab/every.js";
import { best, doubted, missed, placed } from "../src/lab/doubt.js";
import { ERRORS } from "../src/lab/errors-data.js";

test("every galaxy has errors, and no move means the published galaxy", () => {
  for (const [i, g] of GALAXIES.entries()) {
    assert.ok(ERRORS[g.name]);
    assert.ok(Math.abs(missed(g, [0, 0, 0], 2, 1, 0).rms - scores(2, 1, 0)[i]!.rms) < 1e-9);
  }
});
test("doubt never breaks a survivor and stays within three errors", () => {
  for (const held of [0, 1, 2]) doubted(held, 1, 0).forEach((b, i) => {
    assert.ok(b.move.every((z) => Math.abs(z) <= 3));
    if (held !== 1) assert.ok(b.rms <= scores(held, 1, 0)[i]!.rms + 1e-9);
  });
});
test("distance stretches and tilt rescales", () => {
  const g = GALAXIES[0]!, p = placed(g, [1, 0, 0]);
  assert.ok(Math.abs(p.far - g.far - ERRORS[g.name]![0]) < 1e-9 && p.fast === 1);
  assert.ok(best(g, 2, 1, 0).rms >= 0 && LINE === 10);
});
