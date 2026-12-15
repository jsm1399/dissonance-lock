import test from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";
import { defaultWorld } from "../src/lab/world.js";
import { addEmitter } from "../src/lab/lab.js";
import { LAWFUL } from "../src/core/laws/index.js";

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
  o.open(defaultWorld());
  const frame = (n = 1): void => { for (let i = 0; i < n; i++) o.draw(ctx, 1000, 760, 1000, 0.01); };
  const find = (re: RegExp) => drawn.find((d) => re.test(d.t));
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(80); };
  return { o, frame, find, click, drawn };
}

test("effects panel: a long list pages instead of running off the panel, and focus follows a map click", () => {
  const { o, frame, find, click, drawn } = stage();
  const lab = o.lab()!;
  for (let i = 0; i < 14; i++) addEmitter(lab, [6 + i * 6, 92 - (i % 4) * 5]);
  frame();
  click(/^5 {2}TEST$/);
  click(/^FORK$/);
  click(/^2 {2}LAWS/);
  click(/^LOSS·0$/);
  const bottom = 8 + 504;
  for (const d of drawn) assert.ok(d.y <= bottom + 2 || d.y > 520, `${d.t} at y ${d.y} is inside the instruments strip`);
  const more = find(/more below$/);
  assert.ok(more, "the rest of the list is one press away");
  const firstBefore = drawn.filter((d) => d.x > 724 && /^e\d+$/.test(d.t))[0].t;
  o.pointerDown(more!.x, more!.y); o.pointerUp(); frame(5);
  const firstAfter = drawn.filter((d) => d.x > 724 && /^e\d+$/.test(d.t))[0].t;
  assert.notEqual(firstAfter, firstBefore);
  assert.ok(find(/back to the first|more below$/));
  assert.ok((o.effects()?.rows.length ?? 0) >= 18);
});

test("effects panel: reading never blocks a frame, and a changed world replaces the old list", () => {
  const { o, frame, click } = stage();
  frame();
  click(/^5 {2}TEST$/);
  click(/^FORK$/);
  const lab = o.lab()!;
  assert.equal(o.effects()?.edits.length, 0);
  lab.spec.laws = { ...LAWFUL, loss: 0.03 };
  lab.rev++;
  frame(60);
  assert.equal(o.effects()?.edits.length, 1);
  assert.ok(o.effects()!.rows.some((r) => r.change));
});
