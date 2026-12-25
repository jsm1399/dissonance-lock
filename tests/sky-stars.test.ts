import { test } from "node:test";
import assert from "node:assert/strict";
import { ourSky, STARS } from "../src/lab/skystars.js";
import { rideSky } from "../src/lab/ride.js";

const white = "255,255,255", D = Math.PI / 180;
test("every listed star is on the chart", () => {
  for (const [ra, dec] of STARS) assert.equal(ourSky(ra, dec).join(), white);
});
test("with no bending, Orion sits ahead with Betelgeuse upper left", () => {
  const look = (ra: number, dec: number) => {
    const a = (84.053 - ra) * D, c = Math.cos(dec * D);
    return rideSky(c * Math.sin(a), -Math.sin(dec * D), c * Math.cos(a), 0, 3, 0.6, 0, true).join();
  };
  assert.equal(look(88.793, 7.407), white);
  assert.equal(look(84.053, -1.202), white);
  assert.notEqual(look(79.3, 7.407), white);
});
