import test from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";
import { TRIALS } from "../src/lab/trials.js";
import { defaultWorld } from "../src/lab/world.js";

interface Drawn { s: string; x: number; y: number; align: string; size: number; width: number }

function mockCtx(): { ctx: CanvasRenderingContext2D; texts: Drawn[] } {
  const store: Record<string, unknown> = { font: "10px mono", textAlign: "left" };
  const texts: Drawn[] = [];
  const size = (): number => Number(/(\d+(?:\.\d+)?)px/.exec(String(store.font))?.[1] ?? 10);
  const noop = (): void => undefined;
  const ctx = new Proxy(store, {
    get(t, k: string) {
      if (k === "measureText") return (s: string) => ({ width: s.length * size() * 0.6 });
      if (k === "fillText") return (s: string, x: number, y: number) => { texts.push({ s, x, y, align: String(t.textAlign), size: size(), width: s.length * size() * 0.6 }); };
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

const hooks = { onChange() {}, onExit() {}, link: () => "x", copy: async () => true, cleared: () => [] as string[], onTrial() {}, trialLink: () => "x" };
const SIZES: [number, number][] = [[390, 780], [640, 780], [1000, 780]];
const BOT_H = 240;
type Obs = ReturnType<typeof createObservatory>;
const last = (o: Obs, w: number, h: number): Drawn[] => { let out: Drawn[] = []; for (let i = 0; i < 3; i++) { const m = mockCtx(); o.draw(m.ctx, w, h, 1000 + i * 16, 0.016); out = m.texts; } return out; };

test("court render: the overlay shows five principle rows and fits the screen on every trial and size", () => {
  for (const [w, h] of SIZES) for (let i = 0; i < TRIALS.length; i++) {
    if (TRIALS[i].hidden || TRIALS[i].thenHidden) continue;
    const o = createObservatory(hooks);
    o.openTrial(i);
    o.key("a", false);
    const texts = last(o, w, h);
    for (const id of ["ENERGY", "LOOPS", "ORDER", "MEDIUM", "INFO"]) assert.ok(texts.some((t) => t.s === id), `${TRIALS[i].id}@${w}: row ${id}`);
    assert.ok(texts.some((t) => /PRINCIPLE/.test(t.s)), "header");
    for (const t of texts) {
      if (t.y < h - BOT_H + 36) continue;
      const left = t.align === "right" ? t.x - t.width : t.align === "center" ? t.x - t.width / 2 : t.x;
      assert.ok(left >= -1 && left + t.width <= w + 1, `${TRIALS[i].id}@${w}: "${t.s.slice(0, 50)}" spans ${left.toFixed(0)}..${(left + t.width).toFixed(0)}`);
    }
  }
});

test("court render: key A toggles the overlay in the sandbox; a hidden-law trial never shows it", () => {
  const o = createObservatory(hooks);
  o.open(defaultWorld());
  assert.ok(!last(o, 1000, 780).some((t) => t.s === "MEDIUM"));
  o.key("a", false);
  assert.ok(last(o, 1000, 780).some((t) => t.s === "MEDIUM"));
  o.key("a", false);
  assert.ok(!last(o, 1000, 780).some((t) => t.s === "MEDIUM"));
  const hi = TRIALS.findIndex((t) => t.hidden);
  assert.ok(hi >= 0);
  const h = createObservatory(hooks);
  h.openTrial(hi);
  h.key("a", false);
  const texts = last(h, 1000, 780);
  assert.ok(!texts.some((t) => t.s === "MEDIUM" || /PRINCIPLE/.test(t.s)), "the court must not read out hidden laws");
});
