import test from "node:test";
import assert from "node:assert/strict";
import { body, hits, images, seenLine, REACH } from "../src/lab/skyplanet.js";
import { theirPull } from "../src/lab/wormhole.js";
import { orbit } from "../src/lab/orbit.js";

const circle = orbit(3, 1).path;
test("beside the mass it is seen where it is; a quarter orbit later it is behind and seen twice", () => {
  const side = body(circle, 0), back = body(circle, 0.05);
  assert.ok(Math.abs(side.beta - Math.atan(REACH)) < 1e-9 && side.f === 0);
  assert.ok(back.f > 0.3);
  assert.equal(images(back, 1, 3).length, 2);
  assert.match(seenLine(back, 1, 3), /TWICE/);
  assert.equal(images(back, 0, 3).length, 1);
});
test("the traced rays and the solved images agree", () => {
  const p = body(circle, 0.05), ux = p.px / p.beta, uy = p.py / p.beta;
  const [a, b] = images(p, 1, 3);
  assert.ok(hits(a!, ux, uy, theirPull(a!, 1, 3), p));
  assert.ok(hits(b!, -ux, -uy, theirPull(b!, 1, 3), p));
  assert.ok(!hits(p.beta, ux, uy, theirPull(p.beta, 1, 3), p));
});
