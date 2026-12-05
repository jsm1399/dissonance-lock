import test from "node:test";
import assert from "node:assert/strict";
import { adjust, cycleLaw, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS, designOf } from "../src/lab/trials.js";
import type { Design } from "../src/lab/trials.js";
import { lawsOf } from "../src/lab/world.js";
import type { Laws } from "../src/core/laws/index.js";
import { universeSeed, universeShareText } from "../src/game/save.js";

function mockCtx(texts: { s: string; x: number; y: number }[]): CanvasRenderingContext2D {
  const store: Record<string, unknown> = { font: "10px mono", textAlign: "left" };
  const noop = (): void => undefined;
  return new Proxy(store, {
    get(t, k: string) {
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "fillText") return (s: string, x: number, y: number) => { texts.push({ s, x, y }); };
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

test("universeShareText: spoils nothing, pluralises, formats minutes", () => {
  const a = universeShareText("2026-12-05", 3, 142.4, 11, "https://x.test/play/");
  assert.equal(a, "Dissonance-Lock · Daily Universe 2026-12-05\nRepaired a 3-law universe in 2m 22s · 11 edits\nhttps://x.test/play/");
  assert.ok(universeShareText("k", 1, 9.6, 1, "u").includes("in 10s · 1 edit\n"));
  assert.ok(universeShareText("k", 2, 60, 0, "u").includes("in 1m 00s · 0 edits"));
  assert.ok(universeShareText("k", 2, -5, 2, "u").includes("in 0s"));
});

test("daily universe: SHARE appears only once the daily is cleared, copies the text with the real effort", async () => {
  const S = universeSeed("2026-12-05");
  const DI = TRIALS.findIndex((t) => t.id === "designer");
  const copied: string[] = [];
  const dailyArgs: { laws: number; secs: number; edits: number }[] = [];
  const o = createObservatory({
    onChange() {}, onExit() {}, link: () => "x", cleared: () => [] as string[], trialLink: () => "x",
    copy: async (t) => { copied.push(t); return true; },
    dailyText: (r) => { dailyArgs.push(r); return universeShareText("2026-12-05", r.laws, r.secs, r.edits, "https://x.test/play/"); },
  });
  const shareBtn = () => { const tx: { s: string; x: number; y: number }[] = []; o.draw(mockCtx(tx), 1000, 780, 1000, 0.1); return tx.find((q) => q.s === "SHARE"); };
  o.openDaily(S);
  assert.equal(o.trialIdx(), DI);
  assert.equal(shareBtn(), undefined, "no SHARE before the clear");
  solve(o.lab() as Lab, designOf(S));
  for (let i = 0; i < 40; i++) { const tx: { s: string; x: number; y: number }[] = []; o.draw(mockCtx(tx), 1000, 780, 1000 + i * 100, 0.1); }
  assert.equal(o.trialState()?.done, true);
  const b = shareBtn();
  assert.ok(b, "SHARE shown after the clear");
  o.pointerDown(b.x, b.y);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(copied.length, 1);
  const d = designOf(S);
  const laws = 1 + (d.loss > 0 ? 1 : 0) + (d.noise > 0 ? 1 : 0) + (d.limit !== undefined ? 1 : 0);
  assert.equal(dailyArgs[0].laws, laws);
  assert.ok(dailyArgs[0].secs >= 1 && dailyArgs[0].secs < 10, `secs ${dailyArgs[0].secs}`);
  assert.ok(dailyArgs[0].edits >= 1, "the repair took at least one edit");
  assert.ok(copied[0].startsWith("Dissonance-Lock · Daily Universe 2026-12-05\nRepaired a "));
  // the text names no law value and no repair
  assert.ok(!/DIM|loss|noise|limit|r\^/i.test(copied[0].split("\n")[1].replace("law universe", "")));
});

test("an ordinary trial never shows SHARE, nor does a daily without a text hook", () => {
  const mk = (withHook: boolean) => createObservatory({
    onChange() {}, onExit() {}, link: () => "x", cleared: () => [] as string[], trialLink: () => "x", copy: async () => true,
    ...(withHook ? { dailyText: () => "t" } : {}),
  });
  for (const [hook, daily] of [[true, false], [false, true]] as const) {
    const o = mk(hook);
    if (daily) o.openDaily(universeSeed("2026-12-05")); else o.openTrial(0);
    const tx: { s: string; x: number; y: number }[] = [];
    for (let i = 0; i < 3; i++) o.draw(mockCtx(tx), 1000, 780, 1000 + i * 100, 0.1);
    assert.equal(tx.find((q) => q.s === "SHARE"), undefined);
  }
});
