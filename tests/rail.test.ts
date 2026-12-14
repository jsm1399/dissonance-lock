import test from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";

interface D { t: string; x: number; y: number }
function open(rail: boolean, w: number, h: number) {
  const drawn: D[] = [];
  const noop = (): void => {};
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) => k in o ? o[k] : k === "measureText" ? (s: string) => ({ width: s.length * 6.6 }) : k === "fillText" ? (t: string, x: number, y: number) => { drawn.push({ t, x, y }); } : k.startsWith("create") ? () => ({ addColorStop: noop }) : noop,
    set: (o, k: string, v) => { o[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ rail, onChange: noop, onExit: noop, link: () => "", copy: async () => true });
  o.open();
  const frame = (): D[] => { drawn.length = 0; o.draw(ctx, w, h, 1000, 0.01); return drawn; };
  const click = (label: string): void => { const b = frame().find((d) => d.t === label); assert.ok(b, label); o.pointerDown(b.x, b.y); o.pointerUp(); };
  return { o, frame, click };
}
const STAGES = ["1  BUILD", "3  CHANGE", "4  OBSERVE", "5  TEST", "2  LAWS"];

test("rail: every tool of the flat toolbar is in exactly one reachable step and fits above the instruments", () => {
  for (const [w, h] of [[1000, 760], [1440, 900]]) {
    const flat = open(false, w, h), rail = open(true, w, h);
    const toolbar = flat.frame().filter((d) => d.y < 200 && d.t.length > 0).map((d) => d.t);
    const seen = new Set<string>();
    for (const s of STAGES) {
      rail.click(s);
      for (const d of rail.frame()) if (d.x < 280 && d.y < h - 240) seen.add(d.t);
    }
    for (const label of ["SELECT", "EMIT", "CLOCK+", "FORK", "COURT", "HEAT", "LINK", "MENU", "TIME·LOCAL", "PATH·STRAIGHT", "GOAL·OFF"]) assert.ok(toolbar.includes(label) || label === "GOAL·OFF", label);
    for (const label of toolbar.filter((t) => !t.startsWith("×"))) assert.ok(seen.has(label), `${w}: ${label}`);
  }
});

test("rail: the busiest law set still fits, and a bent law is flagged on its step", () => {
  const r = open(true, 1000, 760);
  r.click("3  CHANGE");
  r.click("EPOCH");
  r.o.lab()!.t = 40; r.click("+EPOCH");
  r.click("ARRIVE");
  const low = r.frame().filter((d) => d.x < 280 && /^(THEN·|ARR·|ARRIVE·|\+|EPOCH·|JOIN·|LINK$|MENU$|RESET$)/.test(d.t));
  assert.ok(low.length > 8);
  for (const d of low) assert.ok(d.y < 760 - 240, `${d.t} at ${d.y}`);
  r.click("2  LAWS"); r.click("LAWFUL"); r.click("LOSS·0");
  assert.ok(r.frame().some((d) => d.t === "2  LAWS •"));
});
