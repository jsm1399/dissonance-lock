/** A mind born inside written physics. It never reads a law: it provokes one, says what will reach it, and finds out. */
import type { Deep, Living } from "./deep.js";
import { work, paintMachine, type Machine } from "./machine.js";

import { flee, paintFar } from "./far.js";
import { attend } from "./contact.js";

type Counts = Record<string, Record<number, number>>;
export interface Mind {
  x: number; y: number; e: number; sx: number; sy: number; land: number; lit: number; ring: number;
  mach?: Machine; flat?: boolean; life: number; aim: number; look: number; probe: number; since: number; done: number; got: number; expect: number;
  own: Counts; lore: Counts; hit: number; blind: number; trials: number;
  last?: { x: number; y: number; at: number; expect: number; got: number; mine: boolean };
}
const ACTS = ["watching", "flashing at it", "ringing at it", "throwing at it", "touching it"];
const dist = (x: number, y: number, a: number, b: number): number => Math.hypot(x - a, y - b);
const words = (o: number): string => ["light", "ring", "stone", "a drain"].filter((_, i) => o & (1 << i)).join(" + ") || "nothing";
/** what it believes will come: this one law if tried, else what laws that looked like it did, else nothing */
export function guess(m: Mind, id: number, look: number, p: number): number {
  const c = m.own[`${id}:${p}`] ?? m.lore[`${look}:${p}`];
  return c ? Number(Object.entries(c).sort((a, b) => b[1] - a[1])[0]![0]) : 0;
}
const tries = (c?: Record<number, number>): number => Object.values(c ?? {}).reduce((s, n) => s + n, 0);
function worth(c?: Record<number, number>): number {
  let v = 0;
  for (const [o, n] of Object.entries(c ?? {})) { const b = Number(o); v += n * 0.8 * ((b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) - ((b >> 3) & 1)); }
  return v / Math.max(1, tries(c));
}
export function wake(d: Deep): Mind {
  while (d.pool < 12 && d.motes.length) { d.motes.pop(); d.pool += 4; }
  d.pool -= 12;
  return { x: 450, y: 450, e: 12, sx: 450, sy: 450, land: -9, lit: 0, ring: -9, life: 1, aim: 0, look: 0, probe: 0, since: d.t, done: 0, got: 0, expect: 0, own: {}, lore: {}, hit: 0, blind: 0, trials: 0 };
}
/** the choice comes only from what it has learned: expected gain, plus wanting to know */
function choose(d: Deep, m: Mind, lookOf: (a: Living) => number): void {
  m.aim = 0; m.done = 0; m.since = d.t;
  for (const k of Object.keys(m.own)) if (!d.laws.some((a) => k.startsWith(`${a.id}:`))) delete m.own[k];
  if (m.e < 5) return;
  let best = -1e9;
  for (const a of d.laws) for (let p = 0; p < ACTS.length; p++) {
    const look = lookOf(a), own = m.own[`${a.id}:${p}`], kin = m.lore[`${look}:${p}`];
    const v = worth(own ?? kin) - (p >= 1 && p <= 3 ? 1 : 0) + 2 / (1 + tries(kin)) + 1 / (1 + tries(own)) - dist(m.x, m.y, a.x, a.y) * 0.004;
    if (v > best) { best = v; m.aim = a.id; m.look = look; m.probe = p; }
  }
}
function toward(m: Mind, x: number, y: number, gap: number): boolean {
  const r = dist(m.x, m.y, x, y), go = Math.max(-38, Math.min(38, r - gap));
  if (r > 0) { m.x += ((x - m.x) / r) * go; m.y += ((y - m.y) / r) * go; }
  m.x = Math.max(15, Math.min(885, m.x)); m.y = Math.max(15, Math.min(585, m.y));
  return Math.abs(dist(m.x, m.y, x, y) - gap) < 14;
}
export function think(d: Deep, m: Mind, lookOf: (a: Living) => number): void {
  const up = Math.min(0.05, m.e) + Math.max(0, m.e - 30); m.e -= up; d.pool += up; // it cannot hoard
  if (m.e <= 0.01) { // it starves; the next keeps only what was learned about kinds
    const next = wake(d);
    d.pool += m.e;
    Object.assign(m, next, { life: m.life + 1, lore: m.lore, hit: m.hit, blind: m.blind, trials: m.trials, last: undefined });
    return;
  }
  const i = d.motes.findIndex((q) => !q[2] && dist(q[0], q[1], m.x, m.y) < 16);
  if (i >= 0) { d.motes.splice(i, 1); m.e += 4; }
  if (attend(d, m)) return; // it crosses early and stands clear
  if (flee(d, m)) return;
  if (work(d, m, lookOf)) return;
  const a = d.laws.find((q) => q.id === m.aim);
  if (!a) {
    const food = d.motes.filter((q) => !q[2]).sort((p, q) => dist(p[0], p[1], m.x, m.y) - dist(q[0], q[1], m.x, m.y))[0];
    if (food) toward(m, food[0], food[1], 0);
    if (d.t - m.since >= 1) choose(d, m, lookOf);
    return;
  }
  if (!m.done) {
    // it stands at the same distance for every test but touch, so only what it does differs
    if (toward(m, a.x, a.y, m.probe === 4 ? 35 : 80)) {
      m.expect = guess(m, a.id, m.look, m.probe); m.got = 0; m.since = d.t; m.done = d.t + 3.5;
      if (m.probe >= 1 && m.probe <= 3) { const c = Math.min(1, m.e); m.e -= c; d.pool += c; }
      if (m.probe === 1) m.lit = d.t + 1;
      if (m.probe === 2) m.ring = d.t;
      if (m.probe === 3) { m.sx = a.x; m.sy = a.y; m.land = d.t; }
    } else if (d.t - m.since > 8) choose(d, m, lookOf);
    return;
  }
  const r = dist(m.x, m.y, a.x, a.y);
  let seen = 0;
  if (a.lit - 1 >= m.since && a.lit > d.t && r < 110) seen |= 1;
  if (a.ring >= m.since && Math.abs(r - (d.t - a.ring) * 90) < 14) seen |= 2;
  if (a.land >= m.since && d.t - a.land < 0.5 && dist(m.x, m.y, a.sx, a.sy) < 55) seen |= 4;
  for (const b of [1, 2, 4]) if (seen & b && !(m.got & b)) { const t = Math.min(0.8, a.e); a.e -= t; m.e += t; }
  m.got |= seen;
  if (d.t < m.done) return;
  const mine = m.probe > 0 && m.got !== guess(m, a.id, m.look, 0);
  for (const [c, k] of [[m.own, `${a.id}:${m.probe}`], [m.lore, `${m.look}:${m.probe}`]] as const) { const row = (c[k] ??= {}); row[m.got] = (row[m.got] ?? 0) + 1; }
  m.trials++; if (m.got === m.expect) m.hit++; if (m.got === 0) m.blind++;
  m.last = { x: a.x, y: a.y, at: d.t, expect: m.expect, got: m.got, mine };
  choose(d, m, lookOf);
}
export function paintMind(g: CanvasRenderingContext2D, d: Deep, m: Mind): void {
  const ring = (x: number, y: number, r: number, c: string): void => { g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
  const write = (t: string, x: number, y: number, c: string): void => { g.fillStyle = c; g.font = "13px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(t, Math.max(170, Math.min(730, x)), Math.max(14, y)); };
  paintMachine(g, d, m);
  paintFar(g, d, m);
  const a = d.laws.find((q) => q.id === m.aim), cyan = "#3cf2ff";
  if (a) {
    g.setLineDash([4, 5]); g.strokeStyle = "rgba(60,242,255,0.5)"; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(a.x, a.y); g.stroke();
    if (m.done) { // the expectation, drawn where it should happen
      if (m.expect & 1) { ring(a.x, a.y, 24, cyan); ring(a.x, a.y, 28, cyan); }
      if (m.expect & 2) ring(a.x, a.y, dist(m.x, m.y, a.x, a.y), cyan);
      if (m.expect & 4) ring(m.x, m.y, 22, cyan);
      if (m.expect & 8) ring(m.x, m.y, 15, "#ff6b7d");
      write(`${ACTS[m.probe]}: I expect ${words(m.expect)}`, m.x, m.y + 32, cyan);
    }
    g.setLineDash([]);
  }
  if (d.t - m.ring < 1.2) ring(m.x, m.y, (d.t - m.ring) * 90, "#fff");
  if (d.t - m.land < 1) ring(m.sx, m.sy, 6, "#fff");
  if (m.lit > d.t) { g.fillStyle = "rgba(255,255,255,0.14)"; g.beginPath(); g.arc(m.x, m.y, 55, 0, 7); g.fill(); }
  const r = 7 + Math.min(9, m.e * 0.4);
  g.fillStyle = "#eaffff"; g.beginPath(); g.moveTo(m.x, m.y - r); g.lineTo(m.x + r * 0.7, m.y); g.lineTo(m.x, m.y + r); g.lineTo(m.x - r * 0.7, m.y); g.closePath(); g.fill();
  const v = m.last;
  if (v && d.t - v.at < 2.5) write(v.got === v.expect ? `\u2713 ${words(v.got)}, as expected${v.mine ? ": my doing" : ""}` : `\u2717 expected ${words(v.expect)}, got ${words(v.got)}`, v.x, v.y - 42, v.got === v.expect ? "#5dffb0" : "#ff6b7d");
}
