/** A law changed in one place: inside a patch, signals crawl. You place it with the thing you discovered.
 *  Nobody tells the minds. The first to be kept waiting times the ground and solves for the edge from its own arrivals. */
import type { World, Mind } from "./habitat.js";

export interface Ray { sx: number; sy: number; x: number; y: number; late: number; d: number; j: number }
export interface Edge { x: number; y: number; r: number }
export interface Patch extends Edge { t: number; rays: Ray[]; who?: number; v?: number; from?: number; a?: number; cx?: number; cy?: number; edge?: Edge; verdict?: string; ok?: boolean }
declare module "./habitat.js" { interface World { patch?: Patch } }
type Sig = { x: number; y: number; t0: number; w?: number };
export const R = 100, SLOW = 2, COST = 50, LEG = 4.5, LEGS = 9, LATE = 40;

/** where the thing would take hold now: it faces you, or where you were, by its own law */
export function aim(w: World): [number, number] | null {
  const c = w.caller, you = w.you;
  if (!c || !you || c.won === undefined) return null;
  const past = c.late ? [...c.trail].reverse().find((q) => q[0] <= w.t - 12) ?? c.trail[0] : undefined;
  const fit = (v: number, hi: number): number => Math.max(80, Math.min(hi - 80, v));
  return [fit(2 * c.cx - (past ? past[1] : you.x), 900), fit(2 * c.cy - (past ? past[2] : you.y), 640)];
}

export function hold(w: World): string {
  const at = aim(w), energy = w.energy ?? 100;
  if (!at) return "Nothing to steer yet. Learn the law of the thing that calls.";
  if (w.you!.w) return "Return (T) first. It takes hold on the ground.";
  if (energy < COST) return `It takes ${COST} energy. You have ${energy.toFixed(0)}.`;
  w.energy = energy - COST;
  w.patch = { x: at[0], y: at[1], r: R, t: w.t, rays: [] };
  return "It takes hold. Signals crawl inside it.";
}

/** the stretch of a straight line from a, toward direction (ux, uy), that lies inside the circle */
function span(q: Edge, ax: number, ay: number, ux: number, uy: number): [number, number] | null {
  const f = (q.x - ax) * ux + (q.y - ay) * uy, h = q.r * q.r - ((q.x - ax) ** 2 + (q.y - ay) ** 2 - f * f);
  if (h <= 0) return null;
  const s = Math.sqrt(h);
  return f + s <= 0 ? null : [Math.max(0, f - s), f + s];
}
export function chord(q: Edge, ax: number, ay: number, bx: number, by: number): number {
  const d = Math.hypot(bx - ax, by - ay), s = d ? span(q, ax, ay, (bx - ax) / d, (by - ay) / d) : null;
  return s ? Math.max(0, Math.min(d, s[1]) - s[0]) : 0;
}
const bends = (w: World, p: Sig): Patch | undefined => w.patch && !p.w && p.t0 >= w.patch.t ? w.patch : undefined;
/** extra distance a signal seems to travel on its way to (x, y) */
export function drag(w: World, p: Sig, x: number, y: number): number {
  const q = bends(w, p);
  return q ? (SLOW - 1) * chord(q, p.x, p.y, x, y) : 0;
}
/** how far the front has really got in one direction, when it would have gone r */
export function front(w: World, p: Sig, ux: number, uy: number, r: number): number {
  const q = bends(w, p), s = q && span(q, p.x, p.y, ux, uy);
  if (!s || r <= s[0]) return r;
  const len = s[1] - s[0];
  return r <= s[0] + SLOW * len ? s[0] + (r - s[0]) / SLOW : r - (SLOW - 1) * len;
}

/** one timed signal from post j, by a mind that holds its own idea of the speed */
export function sample(w: World, i: number, m: Mind, sx: number, sy: number, j: number, took: number, muse: (m: Mind, s: string) => void): void {
  const q = w.patch, v = q?.v ?? m.belief;
  if (!q || q.verdict || v === null) return;
  const d = Math.hypot(m.x - sx, m.y - sy), late = took * v - d;
  if (q.who === undefined) {
    if (late < LATE) return;
    const cx = Math.max(200, Math.min(700, (sx + m.x) / 2)), cy = Math.max(180, Math.min(460, (sy + m.y) / 2));
    Object.assign(q, { who: i, v, from: w.t, cx, cy, a: Math.atan2(m.y - cy, m.x - cx) });
    muse(m, "that came late. I will time the ground");
  }
  if (q.who === i) q.rays.push({ sx, sy, x: m.x, y: m.y, late, d, j });
}

/** which explains its own timings best: a new law everywhere, one faulty post, or one place? */
export function solve(rays: Ray[]): { kind: "everywhere" | "post" | "place"; edge?: Edge; slow?: number } {
  const sse = (f: (r: Ray, n: number) => number): number => rays.reduce((s, r, n) => s + (r.late - f(r, n)) ** 2, 0);
  const a = rays.reduce((s, r) => s + r.late * r.d, 0) / rays.reduce((s, r) => s + r.d * r.d, 0);
  const all = sse((r) => a * r.d);
  const one = Math.min(...[0, 1, 2].map((j) => {
    const mine = rays.filter((r) => r.j === j), b = mine.reduce((s, r) => s + r.late, 0) / (mine.length || 1);
    return sse((r) => r.j === j ? b : 0);
  }));
  let best = Infinity, edge: Edge | undefined, slow = 0;
  const ch = new Array<number>(rays.length);
  for (let x = 70; x <= 830; x += 10) for (let y = 70; y <= 570; y += 10) for (let r = 50; r <= 150; r += 10) {
    let top = 0, bot = 0;
    rays.forEach((q, n) => { const c = chord({ x, y, r }, q.sx, q.sy, q.x, q.y); ch[n] = c; top += c * q.late; bot += c * c; });
    if (top <= 0) continue;
    const k = top / bot, e = sse((_, n) => k * ch[n]!);
    if (e < best) { best = e; edge = { x, y, r }; slow = k; }
  }
  return edge && best * 2 < Math.min(all, one) ? { kind: "place", edge, slow } : { kind: all <= one ? "everywhere" : "post" };
}

/** the mind that was kept waiting walks a round of the field, then says what it thinks happened */
export function survey(w: World, m: Mind, i: number, dt: number, muse: (m: Mind, s: string) => void): number | undefined {
  const q = w.patch;
  if (!q || q.who !== i || q.verdict) return undefined;
  const leg = Math.floor((w.t - q.from!) / LEG);
  if (leg >= LEGS) {
    if (q.rays.filter((r) => r.late >= LATE).length < 3) {
      delete q.who; delete q.v; q.rays = [];
      muse(m, "too few late ones to say. I will wait");
      return undefined;
    }
    const s = solve(q.rays), v = q.v!;
    if (s.edge) {
      q.edge = s.edge;
      q.ok = Math.hypot(s.edge.x - q.x, s.edge.y - q.y) < 40 && Math.abs(s.edge.r - q.r) <= 30;
      m.seen = [v]; m.belief = v; m.doubt = [];
      muse(m, "only there. Elsewhere my law holds");
      q.verdict = `${m.name}: only there, about ${(v / (1 + s.slow!)).toFixed(0)} inside. Its edge is ${q.ok ? "RIGHT" : "WRONG"}.`;
    } else {
      muse(m, s.kind === "post" ? "one post is at fault" : "the law changed everywhere");
      q.verdict = `${m.name}: ${s.kind === "post" ? "one post is at fault" : "the law changed everywhere"}. WRONG.`;
    }
    return undefined;
  }
  const a = q.a! + (leg * Math.PI) / 4, x = q.cx! + 190 * Math.cos(a), y = q.cy! + 170 * Math.sin(a);
  m.heading = Math.atan2(y - m.y, x - m.x);
  return Math.hypot(x - m.x, y - m.y) > 12 ? 45 * dt : 0;
}
