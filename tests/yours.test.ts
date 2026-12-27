import { test } from "node:test";
import assert from "node:assert/strict";
import { results, OURS, type Rules } from "../src/lab/yours.js";
const states = (u: Partial<Rules>): string[] => results({ ...OURS, ...u }).map((r) => r.state);
test("our rules survive every measurement that can decide", () => assert.deepEqual(states({}), ["pass", "pass", "pass", "open", "pass"]));
test("double and half gravity break the weighed stars; one flare cannot tell", () => {
  for (const law of [1, 3]) assert.deepEqual(states({ law }), ["fail", "pass", "pass", "open", "pass"]);
});
test("no gravity bending breaks both star tests", () => assert.deepEqual(states({ law: 2 }), ["fail", "pass", "pass", "fail", "pass"]));
test("each rule breaks only its own test", () => {
  assert.equal(states({ speed: 8 })[1], "fail");
  assert.equal(states({ dims: 3 })[2], "fail");
});
test("a measurably different pull breaks Mercury's orbit and nothing else", () => {
  assert.deepEqual(states({ pull: 8 }), ["pass", "pass", "pass", "open", "fail"]);
});
test("in 2D or 4D the weighed stars are not judged and the flare and Mercury break", () => {
  for (const pull of [0, 11]) assert.deepEqual(states({ pull }), ["open", "pass", "pass", "fail", "fail"]);
});
