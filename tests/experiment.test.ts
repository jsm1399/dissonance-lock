import test from "node:test"; import assert from "node:assert/strict";
import { createWorld, keep, rewind, step, type World } from "../src/lab/habitat.js";
import { sprout, grant, type Law } from "../src/lab/experiment.js";
for (const law of ["near", "self"] as Law[]) test(`two runs, law ${law}`, () => {
  let w: World = createWorld(); sprout(w, law); const past: World[] = [];
  const run = (until: () => boolean) => { for (let n = 0; n < 2000 && !until(); n++) { step(w, 0.05); keep(past, w); } assert.ok(until()); };
  run(() => w.bloom!.e.stage === "ask"); grant(w); w = rewind(w, past)!;
  assert.equal(w.bloom!.e.stage, "again");
  run(() => w.bloom!.e.stage === "test"); assert.equal(w.bloom!.e.me, law === "near");
  run(() => w.bloom!.e.stage === "done"); assert.notEqual(w.bloom!.e.right, false);
});
