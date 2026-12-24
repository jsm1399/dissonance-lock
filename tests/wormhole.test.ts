import { test } from "node:test";
import assert from "node:assert/strict";
import { ellipK, exoticSuns, otherShare, wormBend, wormRay } from "../src/lab/wormhole.js";
import { wormPlace } from "../src/lab/approach.js";

/** independent check: step the ray equations (l, angle) with RK4 until far away */
function march(l: number, th: number): { side: number; sweep: number } {
  const L = Math.sqrt(l * l + 1) * Math.sin(th);
  const f = (q: number[]): number[] => { const r2 = q[0]! * q[0]! + 1; return [q[1]!, L * L * q[0]! / (r2 * r2), L / r2]; };
  let q = [l, -Math.cos(th), 0];
  while (Math.abs(q[0]!) < 2000) {
    const h = 0.01 * Math.sqrt(q[0]! * q[0]! + 1), add = (k: number[], c: number): number[] => q.map((v, i) => v + c * k[i]!);
    const a = f(q), b = f(add(a, h / 2)), c = f(add(b, h / 2)), d = f(add(c, h));
    q = q.map((v, i) => v + h / 6 * (a[i]! + 2 * b[i]! + 2 * c[i]! + d[i]!));
  }
  return { side: Math.sign(q[0]!), sweep: q[2]! + L / Math.abs(q[0]!) };
}
test("exact rays agree with step-by-step integration, both sides and in the throat", () => {
  for (const l of [6, 1, 0, -1.5]) for (const th of [0.05, 0.4, 0.9, 1.4, 1.9, 2.6, 3.1]) {
    const a = wormRay(l, th), b = march(l, th);
    assert.equal(a.side, b.side, `side l=${l} th=${th}`);
    assert.ok(Math.abs(a.sweep - b.sweep) < 2e-3, `sweep l=${l} th=${th}: ${a.sweep} vs ${b.sweep}`);
  }
});
test("weak bending, shares of sky, exotic mass and flight path", () => {
  assert.ok(Math.abs(ellipK(0) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(wormBend(100) / (Math.PI / 4 / 1e4) - 1) < 1e-3);
  assert.ok(Math.abs(otherShare(0) - 0.5) < 1e-12);
  assert.ok(Math.abs(otherShare(3) + otherShare(-3) - 1) < 1e-12);
  assert.ok(Math.abs(exoticSuns(1000) - 1.064) < 0.002);
  assert.ok(Math.abs(wormPlace(1) - 20) < 1e-9 && wormPlace(0.5) === 0 && Math.abs(wormPlace(0) + 20) < 1e-9);
});
