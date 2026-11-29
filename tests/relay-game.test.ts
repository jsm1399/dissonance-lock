import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../src/game/levels.js";
import type { LevelDef } from "../src/game/levels.js";
import { BRIEFS } from "../src/game/lore.js";
import { StrataTree } from "../src/core/strata/index.js";
import { newGame, probeSpread, step, TICK } from "../src/game/state.js";
import type { Game, Input, Pulse } from "../src/game/state.js";
import { calibrate } from "../src/game/gen.js";

const idle: Input = { dx: 0, dy: 0, anchor: false };
const run = (g: Game, seconds: number) => { for (let i = 0; i < Math.round(seconds / TICK) && g.phase === "playing"; i++) step(g, idle); };
/** every pulse launched while idling for `seconds` (g.heard only keeps a 12 s window), in launch order */
function collect(g: Game, seconds: number): Pulse[] {
  const seen = new Map<number, Pulse>();
  for (let i = 0; i < Math.round(seconds / TICK) && g.phase === "playing"; i++) {
    step(g, idle);
    for (const p of g.flight) seen.set(p.id, p);
    for (const p of g.heard) seen.set(p.id, p);
  }
  return [...seen.values()].sort((a, b) => a.emitRoot - b.emitRoot || a.id - b.id);
}
const near = (a: number, b: number, eps = 0.06) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);
const L8 = LEVELS[7];

/** uniform medium (speed 6): S at (20,50) every 4 s, relay R at (80,50) with delay 1.5; the player never moves */
const uniform = (over: Partial<LevelDef> = {}): LevelDef => ({
  ...LEVELS[0], build: () => new StrataTree(2, 6),
  beacons: [
    { name: "S", domain: "root", pos: [20, 50], period: 4, phase: 0.5, hue: 190 },
    { name: "R", domain: "root", pos: [80, 50], period: 99, phase: 0, hue: 40, relay: { from: 0, delay: 1.5 } },
  ],
  start: [50, 50], ...over,
});

test("relay beacon: launches `delay` after the source pulse reaches it, once per source pulse", () => {
  const g = newGame(uniform());
  const all = collect(g, 40);
  const src = all.filter((p) => p.beacon === 0), rel = all.filter((p) => p.beacon === 1);
  assert.ok(src.length >= 8 && rel.length >= 5);
  rel.forEach((r, i) => near(r.emitRoot, src[i].emitRoot + 60 / 6 + 1.5, 0.08)); // flight 10 s + delay 1.5 s
  assert.equal(g.lastLocal[1], rel[rel.length - 1].emitLocal);
  assert.ok(g.lastLocal[0] !== null);
});

test("relay beacons chain: a relay of a relay launches after both flights and both delays", () => {
  const lv = uniform({
    beacons: [
      { name: "S", domain: "root", pos: [10, 50], period: 4, phase: 0.5, hue: 190 },
      { name: "R", domain: "root", pos: [40, 50], period: 99, phase: 0, hue: 40, relay: { from: 0, delay: 1 } },
      { name: "T", domain: "root", pos: [70, 50], period: 99, phase: 0, hue: 300, relay: { from: 1, delay: 2 } },
    ],
  });
  const g = newGame(lv);
  const all = collect(g, 40);
  const s1 = all.filter((p) => p.beacon === 0).sort((a, b) => a.emitRoot - b.emitRoot)[0];
  const t1 = all.filter((p) => p.beacon === 2).sort((a, b) => a.emitRoot - b.emitRoot)[0];
  near(t1.emitRoot, s1.emitRoot + 30 / 6 + 1 + 30 / 6 + 2, 0.1);
});

test("relay beacon: nothing is heard from a relay before it has heard its source (and no pulses leak early)", () => {
  const g = newGame(uniform());
  run(g, 15);
  assert.equal(g.lastLocal[1], null, "the first source pulse is at 4.5 s, its repeat due at 4.5 + 10 + 1.5 = 16 s");
  assert.equal([...g.flight, ...g.heard].filter((p) => p.beacon === 1).length, 0);
  run(g, 3);
  assert.ok(g.lastLocal[1] !== null);
});

test("Level 8: a relay in the shadow of the well is heard BEFORE its cause, and the lattice counts it as inversions", () => {
  const all = collect(newGame({ ...L8, gain: 0, decay: 0, lockRate: 0 }), 60); // neutral copy: the idle player can neither win nor lose
  const a = all.filter((p) => p.beacon === 0), b = all.filter((p) => p.beacon === 1);
  assert.ok(a.length >= 10 && b.length >= 6);
  // relay pulse j repeats source pulse j: count repeats that reached the player before their own cause
  let early = 0, pairs = 0;
  for (let j = 0; j < b.length; j++) {
    if (!Number.isFinite(a[j].arrival) || !Number.isFinite(b[j].arrival)) continue;
    pairs++;
    if (b[j].arrival + 0.25 < a[j].arrival) early++;
  }
  assert.ok(pairs >= 5 && early >= pairs - 1, `only ${early} of ${pairs} repeats beat their cause at the start position`);
  const h = newGame(L8);
  let inv = 0;
  for (let i = 0; i < 20 * 30; i++) { step(h, idle); inv = Math.max(inv, h.inversions); }
  assert.ok(inv >= 3, "causal reversals register as inversions");
});

test("Level 8: registered, briefed, calibrated and winnable by a contour-following bot", () => {
  assert.equal(L8.id, 8);
  assert.equal(L8.tag, "L8");
  assert.ok(BRIEFS[8] && BRIEFS[8].lines.length >= 1);
  assert.ok(L8.beacons.some((b) => b.relay) && L8.beacons.every((b) => !b.relay || (b.relay.from >= 0 && b.relay.from < L8.beacons.length)));
  const pS = L8.decay / L8.gain;
  const { min, max } = calibrate(L8);
  assert.ok(min / L8.spreadCap < pS, "a coherent zone exists");
  assert.ok(max / L8.spreadCap >= pS + 0.22, "an overload zone exists");
  const dirs: [number, number][] = [[0, 0]];
  for (let i = 0; i < 8; i++) dirs.push([Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  for (const start of [L8.start, [50, 50]]) {
    const g = newGame({ ...L8, start: start as [number, number] });
    while (g.phase === "playing" && g.time < 300) {
      const want = Math.min(1, Math.max(0, pS + 0.006 * (45 - g.dissonance)));
      let best = dirs[0], bs = Infinity;
      for (const d of dirs) {
        const q = [Math.min(100, Math.max(0, g.pos[0] + d[0] * 14 * TICK)), Math.min(100, Math.max(0, g.pos[1] + d[1] * 14 * TICK))];
        const sc = Math.abs(Math.min(1, probeSpread(g, q) / L8.spreadCap) - want);
        if (sc < bs) { bs = sc; best = d; }
      }
      step(g, { dx: best[0], dy: best[1], anchor: g.dissonance > 92 && g.charges > 0 });
    }
    assert.equal(g.phase, "won", `bot from ${start} did not win (t=${g.time.toFixed(0)})`);
  }
  // doing nothing at the start loses: the level must be played
  const idleG = newGame(L8);
  run(idleG, 90);
  assert.equal(idleG.phase, "lost");
});

test("relay determinism: identical inputs give identical state on Level 8", () => {
  const a = newGame(L8), b = newGame(L8);
  for (let i = 0; i < 800; i++) {
    const inp = { dx: Math.sin(i / 13), dy: Math.cos(i / 19), anchor: i % 197 === 0 };
    step(a, inp); step(b, inp);
  }
  assert.equal(a.dissonance, b.dissonance);
  assert.equal(a.lock, b.lock);
  assert.deepEqual(a.lastLocal, b.lastLocal);
  assert.equal(a.queue.length, b.queue.length);
});
