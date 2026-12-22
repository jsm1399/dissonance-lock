import test from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";
import { effectsOf } from "../src/lab/effects.js";
import { newLab } from "../src/lab/lab.js";
import { defaultWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";

// open plane, two sources either side of the probe; moving e2 next to it makes its later pulses overtake
function world(x2: number): WorldSpec {
  const s = structuredClone(defaultWorld());
  s.domains = [];
  const base = s.emitters[0];
  s.emitters = [
    { ...base, id: "e1", domain: "root", pos: [20, 50], period: 10, phase: 0 },
    { ...base, id: "e2", domain: "root", pos: [x2, 50], period: 10, phase: 0.5, hue: 40 },
  ];
  return s;
}
const lab = (x: number) => { const l = newLab(world(x)); l.probe = [50, 50]; return l; };

test("order pair: the first fresh pair carries both paths, both arrivals in both realities and a flight run", () => {
  const value = effectsOf(lab(80), lab(48), [50, 50]);
  const pair = value.order.pair;
  assert.ok(pair, "a flipped pair exists");
  const side = pair.world === "A" ? value.order.a : value.order.b;
  const [first, second] = pair.ends;
  assert.equal(first.source, side.first!.early.source);
  assert.equal(second.source, side.first!.late.source);
  assert.ok(first.launch < second.launch && first.t > second.t, "scrambled here");
  assert.ok(first.other.t <= second.other.t + 0.25, "in order in the other reality");
  for (const e of pair.ends) {
    assert.ok(e.legs.length >= 1);
    assert.deepEqual(e.run[0], [0, e.launch]);
    assert.ok(Math.abs(e.run[e.run.length - 1][0] - 1) < 1e-9);
    assert.ok(Math.abs(e.run[e.run.length - 1][1] - e.t) < 1e-6);
  }
});

test("order pair: no flipped pair, nothing to draw", () => {
  assert.equal(effectsOf(lab(80), lab(80), [50, 50]).order.pair, null);
});

function stage() {
  const drawn: { t: string; x: number; y: number }[] = [];
  const noop = (): void => undefined;
  const ctx = new Proxy({ font: "10px mono" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "fillRect") return (x: number, y: number, w: number) => { if (x === 0 && y === 0 && w === 1000) drawn.length = 0; };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ rail: true, onChange() {}, onExit() {}, link: () => "", copy: async () => true } as never);
  const frame = (n = 1, dt = 0.01): void => { for (let i = 0; i < n; i++) o.draw(ctx, 1000, 760, 1000, dt); };
  const find = (re: RegExp) => drawn.find((d) => re.test(d.t));
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(80); };
  return { o, frame, find, click };
}

test("panel: up front on the first screen, and its own button pins and ends a comparison", () => {
  const { o, frame, find, click } = stage();
  o.open(defaultWorld());
  frame();
  assert.ok(find(/^What your change does$/), "shown without visiting TEST");
  click(/^PIN THIS WORLD/);
  assert.ok(o.share(), "pinned");
  click(/^END$/);
  assert.equal(o.share(), null);
  assert.ok(find(/^PIN THIS WORLD/));
});

test("panel: the pair plays on the map, pauses after the later arrival, and hides again", () => {
  const { o, frame, find, click } = stage();
  o.openFork({ a: world(80), b: world(48), editing: "B", probe: [50, 50], z: 0, w: 0, focus: null });
  frame(200);
  click(/^PLAY THIS PAIR ON THE MAP$/);
  const pair = o.effects()!.order.pair!;
  assert.ok(find(/leaves first, .* is heard first$/));
  assert.ok(find(/^in flight$|in flight/), "a pulse is on its way");
  frame(2000, 0.05);
  const stop = Math.max(...pair.ends.map((e) => e.t)) + 0.5;
  assert.ok(Math.abs(o.lab()!.t - stop) < 1e-9, `paused at ${o.lab()!.t}, wanted ${stop}`);
  assert.equal(o.lab()!.playing, false);
  click(/^REPLAY THE PAIR$/);
  assert.ok(o.lab()!.t < stop);
  click(/^HIDE THE PAIR$/);
  assert.equal(find(/is heard first$/), undefined);
  assert.equal(o.lab()!.playing, false);
});
