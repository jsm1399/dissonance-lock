import test from "node:test";
import assert from "node:assert/strict";
import { newLab, setEpoch, strikesOf, settleBent, auditEmitter, emissionsUpTo } from "../src/lab/lab.js";
import { forkLab } from "../src/lab/fork.js";
import { effectsOf, strikeText } from "../src/lab/effects.js";
import { defaultWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";
import { createObservatory } from "../src/lab/observatory.js";

/** one source, open plane, signal speed 6: a pulse launched at t flies 80 units in 13.33 s */
const plain = (): WorldSpec => {
  const w = defaultWorld();
  w.domains = [];
  w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
  return w;
};
const pair = (build: () => WorldSpec, strikeAt: number) => {
  const a = newLab(build()), b = forkLab(a);
  a.probe = [90, 50]; b.probe = [90, 50];
  b.t = strikeAt;
  setEpoch(b);
  return { a, b };
};

test("a change that strikes mid-flight is located on the pulse's path", () => {
  const { a, b } = pair(plain, 46);
  const row = effectsOf(a, b).rows[0];
  assert.equal(row.strikes.length, 1);
  assert.equal(row.strikes[0].world, "B");
  assert.ok(Math.abs(row.strikes[0].launch - 40) < 1e-6);
  const k = row.strikes[0].list[0];
  assert.equal(k.state, "flying");
  assert.ok(Math.abs(k.s - 36) < 0.6 && Math.abs(k.of - 80) < 1e-6, `${k.s} of ${k.of}`);
  assert.ok(Math.abs(k.at[0] - 46) < 0.6 && Math.abs(k.at[1] - 50) < 1e-6, `at ${k.at}`);
  assert.match(row.path, /pulse from t 40\.0 was 3[56] of 80 units along the path when the change struck at t 46/);
});

test("a pulse launched after the change, or delivered before it, says so", () => {
  const late = pair(plain, 60);
  const row = effectsOf(late.a, late.b).rows[0];
  assert.equal(row.strikes[0].list[0].state, "unlaunched");
  assert.match(row.path, /left at t 60\.0, after the change at t 60/);
  const { b } = pair(plain, 46);
  const done = emissionsUpTo(b, 30, 1)[0]; // launched at 20, heard at 33.3
  const k = strikesOf(b, b.spec.emitters[0], done)[0];
  assert.equal(k.state, "arrived");
  assert.ok(Math.abs(k.s - 80) < 1e-6);
  assert.match(strikeText([{ world: "B", launch: 20, list: [k] }]), /had already arrived when the change struck at t 46/);
});

test("under PATH·BENT the spot lies on the route taken and matches where the audit split it", () => {
  const build = (): WorldSpec => {
    const w = defaultWorld();
    w.laws = { ...LAWFUL, path: "bent", loss: 0.03, noise: 0.02 };
    w.domains = [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: 0.1, changes: [] }];
    w.emitters = [{ id: "e1", domain: "root", pos: [10, 50], period: 20, phase: 0, hue: 10 }];
    return w;
  };
  const { a, b } = pair(build, 46);
  const row = effectsOf(a, b).rows[0];
  const k = row.strikes[0].list[0];
  assert.equal(k.state, "flying");
  assert.equal(k.bent, true);
  assert.ok(k.of > 80, `route ${k.of}`);
  const leg = row.legsB[row.legsB.length - 1];
  const poly = [leg.from, ...(leg.via ?? [leg.to])];
  const gap = Math.min(...poly.slice(1).map((q, i) => {
    const p = poly[i], dx = q[0] - p[0], dy = q[1] - p[1], d2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((k.at[0] - p[0]) * dx + (k.at[1] - p[1]) * dy) / d2));
    return Math.hypot(k.at[0] - (p[0] + u * dx), k.at[1] - (p[1] + u * dy));
  }));
  assert.ok(gap < 1e-6, `mark is ${gap} off the drawn route`);
  b.t = 59; settleBent(b);
  const rc = auditEmitter(b)!.audit.epoch!.rc;
  assert.ok(Math.abs(rc - k.s) < 1e-6, `audit split at ${rc}, ledger says ${k.s}`);
  assert.match(row.path, /units along the bent route/);
});

test("a change that is not a mid-run change gets no marks", () => {
  const a = newLab(plain()), b = forkLab(a);
  a.probe = b.probe = [90, 50];
  b.spec.emitters[0].period = 10;
  const fx = effectsOf(a, b);
  assert.ok(fx.rows.every((r) => r.strikes.length === 0));
});

test("the map marks the spot and the ledger says where the pulse was", () => {
  const drawn: string[] = [];
  const noop = (): void => undefined;
  const ctx = new Proxy({ font: "10px mono" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string) => { drawn.push(s); };
      if (k === "fillRect") return (x: number, y: number, w: number) => { if (x === 0 && y === 0 && w === 1000) drawn.length = 0; };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ rail: true, onChange() {}, onExit() {}, link: () => "", copy: async () => true } as never);
  const { a, b } = pair(plain, 46);
  o.openFork({ a: a.spec, b: b.spec, editing: "B", probe: [90, 50], z: 0, w: 0, focus: "e1" });
  const frame = (n = 1): void => { for (let i = 0; i < n; i++) o.draw(ctx, 1000, 760, 1000, 0.01); };
  frame(150);
  const all = drawn.join(" ");
  assert.match(all, /was \d+ of 80 units along the path when the change struck at t 46/);
  assert.ok(drawn.includes("t 46"), "the diamond's label sits on the map");
});
