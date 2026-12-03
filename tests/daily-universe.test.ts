import test from "node:test";
import assert from "node:assert/strict";
import { adjust, cycleLaw, newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { court } from "../src/lab/court.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, designOf } from "../src/lab/trials.js";
import type { Design } from "../src/lab/trials.js";
import { lawsOf } from "../src/lab/world.js";
import type { Laws } from "../src/core/laws/index.js";
import { dailyKey, dailySeed, emptySave, parseSave, universeSeed } from "../src/game/save.js";

const DI = TRIALS.findIndex((t) => t.id === "designer");
const trial = TRIALS[DI];

function mockCtx(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = { font: "10px mono", textAlign: "left" };
  const noop = (): void => undefined;
  return new Proxy(store, {
    get(t, k: string) {
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
}

const set = (l: Lab, o: Partial<Laws>) => { l.spec.laws = { ...lawsOf(l.spec), ...o }; rebuild(l); };
const drop = (l: Lab, k: "lossPow" | "noisePow") => { const x = { ...lawsOf(l.spec) }; delete x[k]; l.spec.laws = x; rebuild(l); };
function solve(l: Lab, d: Design): void {
  while (lawsOf(l.spec).dim !== d.goalDim) cycleLaw(l, "dim");
  if (d.nearest) set(l, { spread: d.goalDim - 1 });
  if (d.lossPow !== undefined) drop(l, "lossPow");
  if (d.noisePow !== undefined) drop(l, "noisePow");
  if (d.limit !== undefined) for (let i = 0; i < 12 && (l.spec.domains.find((x) => x.id === "f")?.rate ?? 0) > d.limit; i++) adjust(l, { kind: "domain", id: "f" }, "rate", -1);
}

function mk(seedBase?: number) {
  const calls = { trial: [] as string[], daily: 0 };
  const o = createObservatory({
    onChange() {}, onExit() {}, link: () => "x", copy: async () => true, cleared: () => [] as string[], trialLink: () => "x",
    onTrial: (id) => { calls.trial.push(id); }, onDaily: () => { calls.daily++; },
    ...(seedBase === undefined ? {} : { seedBase: () => seedBase }),
  });
  return { o, calls };
}
const frames = (o: ReturnType<typeof createObservatory>, n: number) => { const c = mockCtx(); for (let i = 0; i < n; i++) o.draw(c, 1000, 780, 1000 + i * 100, 0.1); };

test("universeSeed: stable per date, in range, a stream of its own", () => {
  const seeds = new Set<number>();
  for (let d = 0; d < 120; d++) {
    const key = dailyKey(new Date(Date.UTC(2026, 11, 1 + d)));
    const s = universeSeed(key);
    assert.equal(s, universeSeed(key));
    assert.ok(Number.isInteger(s) && s >= 0 && s < 1e6);
    assert.notEqual(s, dailySeed(key));
    seeds.add(s);
  }
  assert.ok(seeds.size >= 118, `distinct daily universes: ${seeds.size}`);
});

test("save: the universe day is tolerant", () => {
  assert.equal(emptySave(9).universe, "");
  assert.equal(parseSave(JSON.stringify({ universe: "2026-12-02" }), 9).universe, "2026-12-02");
  for (const bad of [5, null, "tomorrow", "2026-12-2", { a: 1 }]) assert.equal(parseSave(JSON.stringify({ universe: bad }), 9).universe, "");
  assert.equal(parseSave("not json", 9).universe, "");
});

test("daily universe: pinned to its seed whatever the session base, flagged, and Tab leaves it", () => {
  const S = universeSeed("2026-12-02");
  const { o } = mk(777777);
  o.openDaily(S);
  assert.deepEqual(o.trialState() && { d: o.trialState()?.daily, s: o.trialState()?.seed }, { d: true, s: S });
  assert.equal(o.trialIdx(), DI);
  assert.equal(JSON.stringify((o.lab() as Lab).spec), JSON.stringify(trial.world(S)));
  o.openDaily(S);
  assert.equal(JSON.stringify((o.lab() as Lab).spec), JSON.stringify(trial.world(S)), "repeats identically");
  o.key("tab", false);
  assert.equal(o.trialState()?.daily, false);
  assert.equal(o.trialIdx(), DI + 1);
  o.openTrial(DI);
  assert.equal(o.trialState()?.daily, false);
  assert.equal(o.trialState()?.seed, 777779, "a normal open uses the session sequence again (the pinned opens drew none, Tab drew 777778)");
});

test("daily universe: clearing it reports onDaily, not onTrial; a normal Trial 18 reports onTrial, not onDaily", () => {
  const S = universeSeed("2026-12-02");
  const a = mk();
  a.o.openDaily(S);
  frames(a.o, 3);
  assert.equal(a.o.trialState()?.done, false, "the start is broken");
  solve(a.o.lab() as Lab, designOf(S));
  frames(a.o, 20);
  assert.equal(a.o.trialState()?.done, true);
  assert.equal(a.calls.daily, 1);
  assert.deepEqual(a.calls.trial, []);
  const b = mk(40);
  b.o.openTrial(DI);
  solve(b.o.lab() as Lab, designOf(41));
  frames(b.o, 20);
  assert.equal(b.calls.daily, 0);
  assert.deepEqual(b.calls.trial, ["designer"]);
});

test("daily universe: every date for a year is condemned at the start and solvable", () => {
  for (let d = 0; d < 365; d++) {
    const key = dailyKey(new Date(Date.UTC(2026, 11, 2 + d)));
    const S = universeSeed(key);
    const l = newLab(trial.world(S)); l.t = trial.t;
    assert.equal(trial.check(l, { guess: null, seed: S }).ok, false, `${key} starts solved`);
    assert.equal(court(l).clean, false, `${key}: court must condemn the start`);
    solve(l, designOf(S));
    const r = trial.check(l, { guess: null, seed: S });
    assert.equal(r.ok, true, `${key} seed ${S}: ${r.status}`);
  }
});
