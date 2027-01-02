/** A third reality whose only physics is written laws: what catches energy persists and breeds, what starves fades. */
import type { World } from "./habitat.js";
import { compose, read, site, type Clause, type Deed, type Sense, type Twist } from "./written.js";
import { arrive, conduct } from "./machine.js";
import { visit } from "./far.js";
import { paintMind, think, type Mind } from "./born.js";

export interface Living {
  id: number; gen: number; law: Clause[]; x: number; y: number; e: number; sx: number; sy: number; land: number;
  lit: number; ring: number; beat: number; was: boolean[]; at: number[]; due: number[]; n: number[];
}
export interface Deep { engine?: import("./engine.js").Engine; laws: Living[]; motes: [number, number, number?][]; pool: number; t: number; at: number; seed: number; born: number; died: number; next: number; mind?: Mind }
type Body = Pick<Living, "x" | "y" | "e" | "sx" | "sy" | "land" | "lit" | "ring">;
declare module "./habitat.js" { interface World { deep?: Deep } }

export const DW = 900, DH = 600;
const STEP = 0.25, CAP = 24, SENSES: Sense[] = ["stone", "near", "light", "ring", "beat"];
const DEEDS: Deed[] = ["light", "throw", "draw", "ring", "slow", "again"], TWISTS: Twist[] = ["", "not", "late", "third"];
const roll = (d: Deep, n: number): number => { d.seed = (d.seed * 48271) % 2147483647; return d.seed % n; };
const pick = <T>(d: Deep, l: readonly T[]): T => l[roll(d, l.length)]!;
const dist = (x: number, y: number, a: number, b: number): number => Math.hypot(x - a, y - b);
const clamp = (v: number, hi: number): number => Math.max(15, Math.min(hi - 15, v));

/** the copy is never exact: one part of one clause changes */
export function alter(d: Deep, law: Clause[]): Clause[] {
  const out = law.map((c) => ({ ...c })), c = out[roll(d, 2)]!, part = roll(d, 3);
  if (part === 0) c.when = pick(d, SENSES.filter((s) => s !== c.when));
  else if (part === 1) c.twist = pick(d, TWISTS.filter((s) => s !== c.twist));
  else c.does = pick(d, DEEDS.filter((s) => s !== c.does && (s !== "again" || out.every((o) => o.does !== "again"))));
  return out;
}
function birth(d: Deep, law: Clause[], x: number, y: number, e: number, gen: number): void {
  d.laws.push({ id: d.next++, gen, law, x, y, e, sx: x, sy: y, land: -9, lit: 0, ring: -9, beat: d.t, was: [false, false], at: [0, 0], due: [0, 0], n: [0, 0] });
}
/** seeded only by what the minds wrote; their energy comes out of the same finite supply */
function seed(w: World, d: Deep, count: number): void {
  for (let i = 0; i < count && d.pool >= 12; i++) {
    const kept = w.scribe?.kept.length === 2 ? w.scribe.kept : compose(w, i % w.minds.length);
    const law = alter(d, i ? alter(d, kept) : kept);
    d.pool -= 12; birth(d, law, 60 + roll(d, DW - 120), 60 + roll(d, DH - 120), 12, 0);
  }
}
export function found(w: World, now: number): Deep {
  const d: Deep = { laws: [], motes: [], pool: 800, t: 0, at: now, seed: (w.seed % 2147483646) + 1, born: 0, died: 0, next: 1 };
  while (d.motes.length < 90) { d.motes.push([15 + roll(d, DW - 30), 15 + roll(d, DH - 30)]); d.pool -= 4; }
  seed(w, d, 10);
  return d;
}
function catchAt(d: Deep, a: Living, x: number, y: number, reach: number): void {
  const i = d.motes.findIndex((m) => !m[2] && dist(m[0], m[1], x, y) < reach);
  if (i >= 0) { d.motes.splice(i, 1); a.e += 4; }
}
function act(d: Deep, a: Living, deed: Deed, k: number): void {
  if (deed === "again") { const o = a.law[1 - k]!.does; if (o !== "again") act(d, a, o, 1 - k); return; }
  const cost = Math.min(1, a.e); a.e -= cost; d.pool += cost;
  if (deed === "light") a.lit = d.t + 1;
  else if (deed === "ring") a.ring = d.t;
  else if (deed === "slow") { for (const b of d.laws) if (b !== a && dist(a.x, a.y, b.x, b.y) < 70) b.due = b.due.map((t) => t && t + STEP); }
  else {
    const turn = roll(d, 628) / 100, r = deed === "throw" ? 30 + roll(d, 50) : 0;
    a.sx = clamp(a.x + r * Math.cos(turn), DW); a.sy = clamp(a.y + r * Math.sin(turn), DH); a.land = d.t;
    if (deed === "draw") { a.x = clamp(a.x + Math.cos(turn) * 12, DW); a.y = clamp(a.y + Math.sin(turn) * 12, DH); a.sx = a.x; a.sy = a.y; }
  }
  catchAt(d, a, a.sx, a.sy, deed === "ring" ? 70 : 42);
}
/** who, if anyone, this sense is reaching: a law, itself, or nothing */
function sensed(d: Deep, a: Living, s: Sense): Body | undefined {
  const all: Body[] = d.mind ? [...d.laws, d.mind] : d.laws;
  if (s === "beat") return d.t - a.beat < STEP ? a : undefined;
  if (s === "near") return all.find((b) => b !== a && dist(a.x, a.y, b.x, b.y) < 55);
  if (s === "light") return all.find((b) => b !== a && b.lit > d.t && dist(a.x, a.y, b.x, b.y) < 110) ?? (a.lit > d.t ? a : undefined);
  if (s === "ring") return all.find((b) => b !== a && d.t - b.ring < 1.2 && Math.abs(dist(a.x, a.y, b.x, b.y) - (d.t - b.ring) * 90) < 14) ?? (d.t - a.ring >= 0.7 && d.t - a.ring < 1 ? a : undefined);
  if (s === "stone") return all.find((b) => b !== a && d.t - b.land < 0.5 && dist(a.x, a.y, b.sx, b.sy) < 55) ?? (dist(a.x, a.y, a.sx, a.sy) < 10 ? a : undefined);
  return undefined;
}
export function tick(w: World, d: Deep): void {
  d.t += STEP;
  // the supply drifts, so a law that stays put is still passed by
  for (const m of d.motes) { m[0] = (m[0] + 5) % DW; m[1] = (m[1] + 3 * Math.sin(m[0] / 70) + DH) % DH; }
  for (const a of [...d.laws]) {
    if (d.t - a.beat >= 3) a.beat = d.t;
    a.law.forEach((c, k) => {
      const from = sensed(d, a, c.when), now = c.twist === "not" ? !from : !!from, edge = now && (!a.was[k] || d.t - a.at[k]! >= 2.5);
      a.was[k] = now;
      if (edge) {
        a.at[k] = d.t;
        if (from && from !== a && c.twist !== "not") conduct(d, a.id, (v) => v.law.forEach((o, j) => act(d, v, o.does, j)));
        // sensing another takes some of what it has
        if (from && from !== a && c.twist !== "not") { const take = Math.min(0.8, from.e); from.e -= take; a.e += take; if (from === d.mind && a.id === d.mind.aim) d.mind.got |= 8; }
        if (!a.due[k] && (c.twist !== "third" || a.n[k]!++ % 3 === 0)) a.due[k] = d.t + (c.twist === "late" ? 2.5 : 0.5);
      }
      if (a.due[k] && d.t >= a.due[k]!) { a.due[k] = 0; act(d, a, c.does, k); }
    });
    const up = Math.min(0.05, a.e); a.e -= up; d.pool += up;
  }
  arrive(d);
  if (d.mind) think(d, d.mind, (a) => hue(a.law)); // it is told only what a law looks like
  if (d.mind) visit(d, d.mind, STEP);
  d.laws = d.laws.filter((a) => { if (a.e > 0.01) return true; d.pool += a.e; d.died++; return false; });
  for (const a of [...d.laws]) if (a.e >= 18 && d.laws.length < CAP) {
    a.e /= 2; d.born++;
    birth(d, alter(d, a.law), clamp(a.x + roll(d, 161) - 80, DW), clamp(a.y + roll(d, 161) - 80, DH), a.e, a.gen + 1);
  }
  if (d.pool >= 4 && d.motes.length < 120) { d.motes.push([15 + roll(d, DW - 30), 15 + roll(d, DH - 30)]); d.pool -= 4; }
  if (d.laws.length < 3) seed(w, d, 3);
}
/** lives through the time since it was last seen, here or away; returns the seconds lived */
export function tide(w: World, d: Deep, now: number): number {
  const n = Math.max(0, Math.floor((now - d.at) / (STEP * 1000)));
  for (let i = 0; i < Math.min(n, 3600); i++) tick(w, d);
  d.at += n * STEP * 1000;
  return n * STEP;
}
export const nearest = (d: Deep, x: number, y: number): Living | undefined =>
  d.laws.filter((a) => dist(a.x, a.y, x, y) < 45).sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y))[0];
/** your hand: carry a law out of here into the flat world */
export function draw_out(w: World, x: number, y: number): string {
  const a = w.deep && nearest(w.deep, x, y);
  if (!a || !w.you) return "Move onto a law to take it.";
  const kept = a.law.map((c) => ({ ...c }));
  w.scribe = { who: 0, critic: 1, stage: "held", since: w.t, tries: 1, site: site(w, w.you.x, w.you.y, kept), kept, score: 0, say: "You carry a law out of the deep." };
  return "Taken. Press M to go home, then C to set it down.";
}
const hue = (l: Clause[]): number => (DEEDS.indexOf(l[0]!.does) * 60 + DEEDS.indexOf(l[1]!.does) * 17) % 360;

export function paint(g: CanvasRenderingContext2D, d: Deep, cw: number, ch: number, x: number, y: number, say: string): void {
  const s = Math.min(cw / DW, (ch - 130) / DH), ox = (cw - DW * s) / 2, oy = 60;
  const disc = (px: number, py: number, r: number, style: string, fill: boolean): void => {
    g.beginPath(); g.arc(px, py, Math.max(0.5, r), 0, 7);
    if (fill) { g.fillStyle = style; g.fill(); } else { g.strokeStyle = style; g.stroke(); }
  };
  const write = (t: string, px: number, py: number, c: string, size: number): void => { g.fillStyle = c; g.font = `${size}px ui-monospace, monospace`; g.textAlign = "center"; g.fillText(t, px, py); };
  g.save(); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = "#07020f"; g.fillRect(0, 0, cw, ch);
  g.translate(ox, oy); g.scale(s, s); g.lineWidth = 1.5;
  for (const m of d.motes) disc(m[0], m[1], 2, "#ffd76a", true);
  for (const a of d.laws) {
    const h = hue(a.law), c = `hsl(${h} 90% 65%)`, r = 5 + Math.min(14, a.e * 0.6);
    if (a.lit > d.t) disc(a.x, a.y, 55, `hsl(${h} 90% 65% / 0.16)`, true);
    if (d.t - a.ring < 1.2) disc(a.x, a.y, (d.t - a.ring) * 90, `hsl(${h} 90% 70% / 0.6)`, false);
    if (d.t - a.land < 1.5) { g.strokeStyle = c; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.sx, a.sy); g.stroke(); disc(a.sx, a.sy, 3, "#fff", true); }
    g.beginPath(); const sides = 3 + DEEDS.indexOf(a.law[0]!.does);
    for (let i = 0; i <= sides; i++) { const q = (i / sides) * 6.283 + d.t * 0.3 + a.id; g.lineTo(a.x + r * Math.cos(q), a.y + r * Math.sin(q)); }
    g.fillStyle = `hsl(${h} 90% 65% / 0.35)`; g.fill(); g.strokeStyle = c; g.stroke();
  }
  if (d.mind) paintMind(g, d, d.mind);
  disc(x, y, 11, "#fff", false); disc(x, y, 2, "#fff", true);
  const a = nearest(d, x, y);
  if (a) {
    disc(a.x, a.y, 30, "#fff", false);
    const top = a.y > DH - 90 ? a.y - 75 : a.y + 45, tx = Math.max(200, Math.min(DW - 200, a.x));
    write(a.gen ? `born here, generation ${a.gen}: no one composed it` : "seeded from what a mind wrote", tx, top, "#fff", 13);
    a.law.forEach((c, k) => write(read(c), tx, top + 16 * (k + 1), "#dfffee", 13));
  }
  g.restore();
  write(`THE DEEP \u00b7 only written laws act here`, cw / 2, 24, "#c9a8ff", 16);
  write(`${d.laws.length} living \u00b7 ${d.born} born \u00b7 ${d.died} faded \u00b7 oldest line: generation ${Math.max(0, ...d.laws.map((q) => q.gen))}`, cw / 2, 44, "#9a8ab8", 13);
  const m = d.mind;
  if (m) write(`born mind, life ${m.life} \u00b7 energy ${m.e.toFixed(0)} \u00b7 foresaw ${m.hit} of ${m.trials} \u00b7 never learning would get ${m.blind}`, cw / 2, 62, "#3cf2ff", 13);
  write(say || "WASD move \u00b7 C take a law \u00b7 M go home", cw / 2, ch - 30, "#5dffb0", 14);
  g.textAlign = "left";
}
