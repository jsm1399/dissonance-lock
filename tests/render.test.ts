import test from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";
import type { Observatory } from "../src/lab/observatory.js";
import { TRIALS } from "../src/lab/trials.js";
import { defaultWorld } from "../src/lab/world.js";

interface Drawn { s: string; x: number; y: number; align: string; size: number; width: number }

/** A recording stand-in for CanvasRenderingContext2D: drawing is a no-op, text is measured (monospace 0.6em) and logged. */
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

/** Draw a few frames; returns every text drawn on the last one. Throws if anything in the scene throws. */
function frames(o: Observatory, w: number, h: number, n = 3): Drawn[] {
  let out: Drawn[] = [];
  for (let i = 0; i < n; i++) {
    const { ctx, texts } = mockCtx();
    o.draw(ctx, w, h, 1000 + i * 16, 0.016);
    out = texts;
  }
  return out;
}

/** Text in the instrument panel must stay inside the screen: that region is fully laid out by the app, not clipped by the map. */
function assertPanelFits(texts: Drawn[], w: number, h: number, what: string): number {
  let checked = 0;
  for (const t of texts) {
    if (t.y < h - BOT_H + 36) continue; // below the time slider only
    assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y), `${what}: non-finite text position for "${t.s}"`);
    const left = t.align === "right" ? t.x - t.width : t.align === "center" ? t.x - t.width / 2 : t.x;
    assert.ok(left >= -1 && left + t.width <= w + 1, `${what} @${w}px: "${t.s.slice(0, 50)}…" spans ${left.toFixed(0)}..${(left + t.width).toFixed(0)}`);
    checked++;
  }
  return checked;
}

test("render: the overflow detector itself works (it fires on text that runs off the screen, and counts what it checked)", () => {
  const ok: Drawn = { s: "fits", x: 10, y: 700, align: "left", size: 10, width: 24 };
  assert.equal(assertPanelFits([ok], 390, 780, "ok"), 1);
  assert.throws(() => assertPanelFits([{ ...ok, s: "x".repeat(80), width: 480 }], 390, 780, "long"));
  assert.throws(() => assertPanelFits([{ ...ok, align: "right", x: 20, width: 90 }], 390, 780, "right"));
  assert.equal(assertPanelFits([{ ...ok, y: 100, width: 9999 }], 390, 780, "map text is not judged"), 0);
});

test("render: every built-in trial draws on a phone, a tablet and a desktop without throwing; panel text stays on screen", () => {
  for (const [w, h] of SIZES) for (let i = 0; i < TRIALS.length; i++) {
    const o = createObservatory(hooks);
    o.openTrial(i);
    const texts = frames(o, w, h);
    assert.ok(texts.length > 5, `trial ${i + 1} drew text`);
    assert.ok(assertPanelFits(texts, w, h, `trial ${TRIALS[i].id}`) >= 5, "the instrument panel was actually checked");
  }
});

test("render: the sandbox survives every view, bulk mode, law cycle and selection at every size", () => {
  for (const [w, h] of SIZES) {
    const o = createObservatory(hooks);
    o.open(defaultWorld());
    assertPanelFits(frames(o, w, h), w, h, "default");
    for (const k of ["h", "v", "v", "v", "b", "z", "i", "s", "v", "b", "b", "t", "m", "d", "x", "n", "g", "p", "1", "2"]) {
      o.key(k, false);
      assertPanelFits(frames(o, w, h, 2), w, h, `after key ${k}`);
    }
  }
});

test("render: selecting each kind of object, scrubbing and playing never throws", () => {
  const o = createObservatory(hooks);
  o.open(defaultWorld());
  const l = o.lab() as NonNullable<ReturnType<Observatory["lab"]>>;
  frames(o, 1000, 780);
  for (const e of l.spec.emitters) {
    const [px, py] = o.toScreen(l.tree.toRootPos(e.domain, e.pos));
    o.pointerDown(px, py); o.pointerUp();
    assertPanelFits(frames(o, 1000, 780), 1000, 780, `emitter ${e.id} selected`);
  }
  for (const d of l.tree.domains()) {
    const [px, py] = o.toScreen(d.centerRoot);
    o.pointerDown(px, py); o.pointerUp();
    assertPanelFits(frames(o, 390, 780), 390, 780, `domain ${d.id} selected`);
  }
  o.key(" ", false);
  for (let i = 0; i < 40; i++) frames(o, 1000, 780, 1);
  o.key(" ", false);
});

import { draw, layout } from "../src/game/render.js";
import type { MenuItem, Ui } from "../src/game/render.js";
import { LEVELS } from "../src/game/levels.js";

test("render: the title menu (tutorial + every level + 6 modes) fits every screen: all rows on screen, none overlapping", () => {
  const rows: MenuItem[] = [{ key: "0", title: "Calibration", blurb: "Learn to read the echoes. Two minutes.", right: "start here" }];
  LEVELS.forEach((L, i) => rows.push({ key: String(i + 1), title: L.name, blurb: L.blurb, right: "★★★ 1:23" }));
  for (const [k, t] of [["D", "Daily Drift"], ["F", "Free Drift"], ["O", "Observatory"], ["T", "Calibration Trials"], ["U", "Daily Universe"]]) rows.push({ key: k, title: t, blurb: "endless · same worlds for everyone · 2026-11-29", right: "depth 3" });
  for (const [w, h] of [[390, 780], [360, 640], [320, 568], [414, 896], [1000, 780], [1280, 600], [800, 480]] as [number, number][]) {
    const ui: Ui = { screen: "title", sel: 0, menu: rows, end: null, hint: null, brief: null, toast: null, muted: false, anchorAt: -1e9, heardAt: -1e9, heardHue: 0,
      hits: { rows: [], anchor: { x: 0, y: 0, w: 0, h: 0 }, menu: { x: 0, y: 0, w: 0, h: 0 }, copy: { x: 0, y: 0, w: 0, h: 0 } } };
    const { ctx } = mockCtx();
    draw(ctx, null, ui, layout(w, h), 1000);
    assert.equal(ui.hits.rows.length, rows.length);
    ui.hits.rows.forEach((r, i) => {
      assert.ok(r.y >= 0 && r.y + r.h <= h, `${w}x${h}: row ${i} (${rows[i].title}) spans ${r.y.toFixed(0)}..${(r.y + r.h).toFixed(0)}`);
      if (i > 0) assert.ok(r.y >= ui.hits.rows[i - 1].y + ui.hits.rows[i - 1].h - 0.5, `${w}x${h}: rows ${i - 1} and ${i} overlap`);
    });
  }
});
