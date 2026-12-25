import test from "node:test";
import assert from "node:assert/strict";
import { homecoming } from "../src/lab/homecoming.js";
import { THEIR_LAWS, THEIR_SPACES } from "../src/lab/wormhole.js";
test("homecoming reports the rules left set", () => {
  const none = THEIR_LAWS.findIndex((l) => l[1] === 0), lines = homecoming(none, 0, 1.03);
  assert.match(lines[0]!, new RegExp(`${THEIR_SPACES[0]}D space.*103%`));
  assert.match(lines[2]!, /bends no light/);
});
