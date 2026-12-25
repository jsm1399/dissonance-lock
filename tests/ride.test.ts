import { test } from "node:test";
import assert from "node:assert/strict";
import { rideRing, rideSky } from "../src/lab/ride.js";

const gold = (th: number, far: number, phi: number) => rideSky(Math.sin(th), 0, Math.cos(th), 1, 3, far, phi).join() === "255,205,95";
test("lined up, the galaxy is a ring at the stated radius", () => {
  const th = rideRing(1, 3, 0.6) * Math.PI / 180;
  assert.ok(gold(th, 0.6, 0));
  assert.ok(!gold(th, 0.6, Math.PI / 2));
});
test("closer to the mass the ring is wider, except in 2D", () => {
  for (const dim of [3, 4, 5]) assert.ok(rideRing(1, dim, 0.3) > rideRing(1, dim, 0.6));
  assert.ok(Math.abs(rideRing(1, 2, 0.3) - rideRing(1, 2, 0.6)) < 1e-6);
});
test("with no bending the galaxy is straight ahead at the start", () => {
  assert.equal(rideSky(0, 0, 1, 0, 3, 0.6, 0).join(), "255,205,95");
});
