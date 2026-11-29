import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../src/game/levels.js";
import { BRIEFS } from "../src/game/lore.js";
import { newGame, probeSpread, step, TICK } from "../src/game/state.js";
import type { Game, Input, Pulse } from "../src/game/state.js";
import { calibrate } from "../src/game/gen.js";

const idle: Input = { dx: 0, dy: 0, anchor: false };
const L9 = LEVELS[8];

/** every pulse a stationary player at `at` receives in `seconds`, with its arrival fixed at that spot */
function listen(at: [number, number], seconds: number): Pulse[] {
  const g = newGame({ ...L9, start: at, gain: 0, decay: 0, lockRate: 0 });
  const seen = new Map<number, Pulse>();
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    step(g, idle);
    for (const p of [...g.flight, ...g.heard]) seen.set(p.id, p);
  }
  return [...seen.values()].sort((a, b) => a.emitRoot - b.emitRoot || a.id - b.id);
}
/** how many j-th repeats of beacon `r` reach `at` before their own cause (beacon `c`, same index), among pairs launched after 20 s */
function reversals(at: [number, number], r: number, c: number): { early: number; pairs: number } {
  const all = listen(at, 70), cause = all.filter((p) => p.beacon === c), eff = all.filter((p) => p.beacon === r);
  let early = 0, pairs = 0;
  for (let j = 0; j < Math.min(cause.length, eff.length); j++) {
    if (eff[j].emitRoot < 20 || !Number.isFinite(cause[j].arrival) || !Number.isFinite(eff[j].arrival)) continue;
    pairs++;
    if (eff[j].arrival + L9.margin < cause[j].arrival) early++;
  }
  return { early, pairs };
}

test("Level 9: registered, briefed, a chain of two (C repeats B repeats A)", () => {
  assert.equal(L9.id, 9);
  assert.equal(L9.tag, "L9");
  assert.ok(BRIEFS[9] && BRIEFS[9].title.toUpperCase().includes(L9.name.toUpperCase()));
  assert.deepEqual(L9.beacons.map((b) => b.relay?.from ?? null), [null, 0, 1, null, null]);
});

test("Level 9: each link has its own shadow, and the lawful south hears every repeat after its call", () => {
  const ne = reversals([84, 22], 1, 0), nw = reversals([16, 16], 2, 1);
  assert.ok(ne.pairs >= 5 && ne.early >= ne.pairs - 1, `NE: B's repeat beat A at only ${ne.early} of ${ne.pairs} pulses`);
  assert.ok(nw.pairs >= 5 && nw.early >= nw.pairs - 1, `NW: C's repeat beat B at only ${nw.early} of ${nw.pairs} pulses`);
  const south = reversals([60, 80], 1, 0), south2 = reversals([60, 80], 2, 1);
  assert.equal(south.early, 0);
  assert.equal(south2.early, 0);
});

test("Level 9: calibrated, winnable by a contour bot from several starts, and idling at the start loses", () => {
  const pS = L9.decay / L9.gain, { min, max } = calibrate(L9);
  assert.ok(min / L9.spreadCap < pS, "a coherent zone exists");
  assert.ok(max / L9.spreadCap >= pS + 0.22, "an overload zone exists");
  const dirs: [number, number][] = [[0, 0]];
  for (let i = 0; i < 8; i++) dirs.push([Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
  for (const start of [L9.start, [50, 50], [16, 16]] as [number, number][]) {
    const g: Game = newGame({ ...L9, start });
    while (g.phase === "playing" && g.time < 300) {
      const want = Math.min(1, Math.max(0, pS + 0.006 * (45 - g.dissonance)));
      let best = dirs[0], bs = Infinity;
      for (const d of dirs) {
        const q = [Math.min(100, Math.max(0, g.pos[0] + d[0] * 14 * TICK)), Math.min(100, Math.max(0, g.pos[1] + d[1] * 14 * TICK))];
        const sc = Math.abs(Math.min(1, probeSpread(g, q) / L9.spreadCap) - want);
        if (sc < bs) { bs = sc; best = d; }
      }
      step(g, { dx: best[0], dy: best[1], anchor: g.dissonance > 92 && g.charges > 0 });
    }
    assert.equal(g.phase, "won", `bot from ${start} did not win (t=${g.time.toFixed(0)})`);
  }
  const g = newGame(L9);
  for (let i = 0; i < 90 / TICK && g.phase === "playing"; i++) step(g, idle);
  assert.equal(g.phase, "lost");
});

test("Level 9: deterministic", () => {
  const a = newGame(L9), b = newGame(L9);
  for (let i = 0; i < 800; i++) {
    const inp = { dx: Math.sin(i / 13), dy: Math.cos(i / 19), anchor: i % 197 === 0 };
    step(a, inp); step(b, inp);
  }
  assert.equal(a.dissonance, b.dissonance);
  assert.deepEqual(a.lastLocal, b.lastLocal);
});
