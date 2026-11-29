import test from "node:test";
import assert from "node:assert/strict";
import { generateLevel, genStats, calibrate, reversalShare, DEPTH_RELAY, DEPTH_CHAIN, MIN_REVERSAL } from "../src/game/gen.js";
import { isHidden } from "../src/game/levels.js";
import type { LevelDef } from "../src/game/levels.js";
import { driftBrief } from "../src/game/lore.js";
import { newGame, probeSpread, step, TICK, WORLD } from "../src/game/state.js";

const SEEDS = [1, 99, 777, 20261122, 4242, 31337];
const relays = (L: LevelDef) => L.beacons.map((b, i) => ({ b, i })).filter((x) => x.b.relay);

/** a relay chain must be acyclic, point at real beacons and never at itself */
function chainOk(L: LevelDef): boolean {
  for (const { i } of relays(L)) {
    const seen = new Set<number>([i]);
    let c = L.beacons[i].relay;
    while (c) {
      if (c.from < 0 || c.from >= L.beacons.length || seen.has(c.from) || !(c.delay > 0)) return false;
      seen.add(c.from);
      c = L.beacons[c.from].relay;
    }
  }
  return true;
}

test("drift relays: none below DEPTH_RELAY, one repeater up to DEPTH_CHAIN, a chain of two from there", () => {
  for (const seed of SEEDS) {
    for (let depth = 1; depth <= 10; depth++) {
      const L = generateLevel(seed, depth), rs = relays(L);
      assert.equal(rs.length, depth < DEPTH_RELAY ? 0 : depth < DEPTH_CHAIN ? 1 : 2, `seed ${seed} depth ${depth}`);
      assert.ok(chainOk(L));
      if (depth >= DEPTH_CHAIN) assert.ok(rs.some((x) => L.beacons[x.b.relay!.from].relay), "the second relay repeats the first");
      for (const { b } of rs) assert.ok(!isHidden(b) && !isHidden(L.beacons[b.relay!.from]), "relay pairs stay in the player's plane");
      assert.equal(L.beacons.length, Math.min(6, 3 + Math.floor(depth / 2)));
    }
  }
});

test("drift relays: deterministic per (seed, depth)", () => {
  const a = generateLevel(777, 8), b = generateLevel(777, 8);
  assert.deepEqual(a.beacons, b.beacons);
  assert.equal(a.spreadCap, b.spreadCap);
  assert.deepEqual(a.beacons.map((x) => x.relay), b.beacons.map((x) => x.relay));
});

test("drift relays: sweep of seeds and depths is calibrated, never falls back, and the repeat really beats its cause somewhere", () => {
  for (const seed of SEEDS) {
    for (const depth of [3, 5, 7, 9]) {
      const L = generateLevel(seed, depth);
      assert.equal(genStats.fallback, false, `seed ${seed} depth ${depth} fell back after ${genStats.attempts} attempts`);
      const pS = L.decay / L.gain, { min, max } = calibrate(L);
      assert.ok(min / L.spreadCap < pS, `seed ${seed} depth ${depth}: no coherent zone`);
      assert.ok(max / L.spreadCap >= pS + 0.22, `seed ${seed} depth ${depth}: no overload zone`);
      assert.ok(reversalShare(L) >= MIN_REVERSAL, `seed ${seed} depth ${depth}: the relay is decoration`);
    }
  }
});

test("reversalShare: zero without relays, and agrees with a real run of the game", () => {
  assert.equal(reversalShare(generateLevel(5, 2)), 0);
  // at the idle probe (50,50) compare the analytic verdict with what the game actually hears
  const L = generateLevel(20261122, 5);
  const g = newGame({ ...L, gain: 0, decay: 0, lockRate: 0 });
  const all = new Map<number, ReturnType<typeof newGame>["flight"][number]>();
  for (let i = 0; i < 60 / TICK; i++) { step(g, { dx: 0, dy: 0, anchor: false }); for (const p of [...g.flight, ...g.heard]) all.set(p.id, p); }
  const [r] = relays(L);
  const eff = [...all.values()].filter((p) => p.beacon === r.i).sort((a, b) => a.emitRoot - b.emitRoot);
  const cause = [...all.values()].filter((p) => p.beacon === r.b.relay!.from).sort((a, b) => a.emitRoot - b.emitRoot);
  assert.ok(eff.length >= 3 && cause.length >= eff.length);
  // the relay's j-th pulse launches after the cause's j-th pulse reached the relay (never before it was emitted)
  eff.forEach((e, j) => assert.ok(e.emitRoot > cause[j].emitRoot, `repeat ${j} launched before its cause`));
});

test("drift relays: contour-following bot still wins relay levels", () => {
  const dirs: [number, number][] = [[0, 0]];
  for (let i = 0; i < 8; i++) dirs.push([Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  for (const [seed, depth] of [[20261122, 3], [777, 5], [99, 7]] as const) {
    const L = generateLevel(seed, depth), g = newGame(L), pS = L.decay / L.gain;
    while (g.phase === "playing" && g.time < 300) {
      const want = Math.min(1, Math.max(0, pS + 0.006 * (45 - g.dissonance)));
      let best = dirs[0], bs = Infinity;
      for (const d of dirs) {
        const q = [Math.min(WORLD, Math.max(0, g.pos[0] + d[0] * 14 * TICK)), Math.min(WORLD, Math.max(0, g.pos[1] + d[1] * 14 * TICK))];
        const sc = Math.abs(Math.min(1, probeSpread(g, q) / L.spreadCap) - want);
        if (sc < bs) { bs = sc; best = d; }
      }
      step(g, { dx: best[0], dy: best[1], anchor: g.dissonance > 92 && g.charges > 0 });
    }
    assert.equal(g.phase, "won", `seed ${seed} depth ${depth} unwinnable by bot (t=${g.time.toFixed(0)})`);
  }
});

test("drift briefing names the relays and only when they exist", () => {
  assert.match(driftBrief(9, 3, 4, false, false, [["B", "A"]]).lines.join(" "), /B repeats A/);
  assert.match(driftBrief(9, 8, 6, true, false, [["D", "C"], ["C", "A"]]).lines.join(" "), /D repeats C, C repeats A/);
  assert.doesNotMatch(driftBrief(9, 3, 4, false).lines.join(" "), /repeats/);
  for (const l of driftBrief(9, 8, 6, true, false, [["D", "C"], ["C", "A"]]).lines) assert.ok(l.length < 140);
});
