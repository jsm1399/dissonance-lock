import test from "node:test";
import assert from "node:assert/strict";
import { findHaven, newLab, orderAt } from "../src/lab/lab.js";

test("haven: a uniform world is in order where found; a silent world has none", () => {
  const lab = newLab({ v: 1, rootSpeed: 6, domains: [], emitters: [
    { id: "e1", domain: "root", pos: [20, 50], period: 4, phase: 0, hue: 10 },
    { id: "e2", domain: "root", pos: [80, 50], period: 4, phase: 0, hue: 200 }] });
  lab.t = 40;
  const p = findHaven(lab);
  assert.ok(p);
  for (const t of [40, 55, 70]) assert.equal(orderAt({ ...lab, probe: p, arrivals: new Map(), rays: new Map() }, t), 1);
  assert.equal(lab.t, 40);
  lab.spec.emitters = [];
  assert.equal(findHaven(lab), null);
});
