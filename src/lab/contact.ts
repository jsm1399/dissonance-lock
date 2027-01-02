/** Contact. The dweller in the fourth direction is a mind. Neither side has words: a sign means only what each has found follows it. */
import type { Deep } from "./deep.js";
import type { Mind } from "./born.js";
import type { Far } from "./far.js";

type Urn = number[][];
type P = [number, number];
export interface Contact {
  say: Urn; hear: Urn; reply: Urn; heed: Urn; scrambled?: boolean; hunger: number;
  on: boolean; t0: number; food: number; side: number; sign: number; heard: number; ground: number; shape: number; saw: number; go: number;
  log: number[][]; last?: { at: number; x: number; y: number; found: boolean; met: boolean };
}
declare module "./deep.js" { interface Deep { contact?: Contact } }

const G: P[] = [[190, 170], [710, 170], [450, 405]], S: P[] = [[170, 0], [0, 170], [-170, 0]], K = 0.5;
const urn = (): Urn => [[1, 1, 1], [1, 1, 1], [1, 1, 1]];
export const meetAnew = (): Contact => ({ say: urn(), hear: urn(), reply: urn(), heed: urn(), hunger: 5, on: false, t0: 0, food: 0, side: 0, sign: -1, heard: 0, ground: 0, shape: -1, saw: 0, go: -1, log: [] });
const rnd = (d: Deep, n: number): number => { d.seed = (d.seed * 48271) % 2147483647; return d.seed % n; };
/** habit: what has worked is likelier, but nothing is ever ruled out */
function draw(d: Deep, row: number[]): number {
  let r = (rnd(d, 100000) / 100000) * row.reduce((s, v) => s + v ** 3, 0);
  return Math.max(0, row.findIndex((v) => (r -= v ** 3) < 0));
}
const learn = (row: number[], i: number, ok: boolean): void => { row[i] = ok ? Math.min(30, row[i]! + 2) : Math.max(0.3, row[i]! * 0.6); };
function aim(f: Far, ground: number): void {
  const a = f.at!, left = a[2] / 30, [x, y] = G[ground]!;
  f.v = [(x - a[0]) / left, (y - a[1]) / left, -30]; f.locked = true; f.seen = []; f.guess = undefined;
}
export function approach(d: Deep, f: Far): void {
  const c = d.contact!;
  Object.assign(c, { on: true, t0: d.t, food: rnd(d, 3), side: rnd(d, 3), sign: -1, shape: -1, go: -1, ground: rnd(d, 3) });
  f.at = [450, 260, 240]; aim(f, c.ground); // unprompted, it heads wherever it pleases
}
export function talk(d: Deep, f: Far): void {
  const c = d.contact!, age = d.t - c.t0;
  if (!c.on) return;
  if (c.sign < 0 && age >= 1.5 && age < 4 && f.limb) { // only the mind can see where the food is
    c.sign = draw(d, c.say[c.food]!); c.heard = c.scrambled ? rnd(d, 3) : c.sign;
    c.ground = draw(d, c.hear[c.heard]!); aim(f, c.ground);
  }
  if (c.sign >= 0 && c.shape < 0 && age >= 3) { // only the dweller knows which side it will open on
    c.shape = draw(d, c.reply[c.side]!); c.saw = c.scrambled ? rnd(d, 3) : c.shape; c.go = draw(d, c.heed[c.saw]!);
  }
}
/** the mind walks to where the answer has come to mean, beside the breach it foresees */
export function attend(d: Deep, m: Mind): boolean {
  const c = d.contact, f = d.far;
  if (!c?.on || c.go < 0 || !f?.at) return false;
  const [gx, gy] = f.guess ? [f.guess.x, f.guess.y] : G[c.food]!, x = Math.max(15, Math.min(885, gx + S[c.go]![0])), y = Math.max(15, Math.min(585, gy + S[c.go]![1]));
  const r = Math.hypot(x - m.x, y - m.y), go = Math.min(38, r);
  if (r > 0) { m.x += ((x - m.x) / r) * go; m.y += ((y - m.y) / r) * go; }
  m.aim = 0; m.done = 0; m.since = d.t;
  return true;
}
/** nobody is told anything: energy arrives or leaves, and each keeps or drops the habit that came before */
export function settle(d: Deep, m: Mind): void {
  const c = d.contact!;
  if (!c.on) return;
  c.on = false;
  if (c.sign < 0 || c.go < 0) return;
  const [x, y] = G[c.ground]!, found = c.ground === c.food, met = Math.hypot(m.x - x - S[c.side]![0], m.y - y - S[c.side]![1]) < 60;
  const gain = Math.min(d.pool, (found ? 3 : 0) + (met ? 3 : 0)); m.e += gain; d.pool -= gain;
  const loss = Math.min(m.e, (found ? 0 : 1) + (met ? 0 : 0.5)); m.e -= loss; d.pool += loss;
  learn(c.say[c.food]!, c.sign, found); learn(c.hear[c.heard]!, c.ground, found);
  learn(c.reply[c.side]!, c.shape, met); learn(c.heed[c.saw]!, c.go, met);
  c.hunger = found ? Math.max(0, c.hunger - 3) : Math.min(9, c.hunger + 1);
  c.log.push([+found, +met]); if (c.log.length > 60) c.log.shift();
  c.last = { at: d.t, x, y, found, met };
}
export function paintContact(g: CanvasRenderingContext2D, d: Deep, m: Mind, limb: P[]): void {
  const c = d.contact, f = d.far;
  if (!c || !f) return;
  const line = (p: P, q: P, col: string): void => { g.strokeStyle = col; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); };
  const star = (x: number, y: number, n: number, r: number, col: string): void => {
    g.strokeStyle = col; g.beginPath();
    for (let i = 0; i <= n; i++) { const q = (i / n) * 6.283 - 1.571; g.lineTo(x + r * Math.cos(q), y + r * Math.sin(q)); }
    g.stroke();
  };
  const hue = ["#3cf2ff", "#ffd76a", "#5dffb0"];
  g.save(); g.lineWidth = 2;
  G.forEach(([x, y], i) => {
    star(x, y, 24, 34, "rgba(255,255,255,0.25)");
    if (c.on && i === c.food) { g.fillStyle = "#ffd76a"; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(x + 18 * Math.cos(k + d.t), y + 18 * Math.sin(k * 2 + d.t), 3.5, 0, 7); g.fill(); } }
  });
  if (c.on && f.at) {
    const p: P = [f.at[0] + K * f.at[2], f.at[1] - K * f.at[2]];
    star(p[0], p[1], 12, 16 + c.hunger, "#ff8ad8"); // the dweller's body, swollen with want
    if (c.sign >= 0) { // the mind's sign: one joint flares, and it travels out
      const j = limb[c.sign]!, k = (d.t * 1.4) % 1;
      g.lineWidth = 4; star(j[0], j[1], 24, 11 + 9 * k, hue[c.sign]!); line(j, p, hue[c.sign]!);
      line(p, G[c.ground]!, hue[c.sign]!); // where that sign sent it
    }
    if (c.shape >= 0) { // the answer: the dweller takes a shape
      g.lineWidth = 4; star(p[0], p[1], 3 + c.shape, 34 + 3 * Math.sin(d.t * 6), "#fff");
      star(m.x, m.y, 3 + c.shape, 20, "rgba(255,255,255,0.8)");
    }
  }
  const l = c.last;
  if (l && d.t - l.at < 2.5) {
    const r = 40 + (d.t - l.at) * 50;
    g.lineWidth = 5; star(l.x, l.y, 24, r, l.found ? "#5dffb0" : "#ff5c7a"); star(m.x, m.y, 24, r / 2, l.met ? "#5dffb0" : "#ff5c7a");
  }
  // the last meetings, oldest first: top row the food was found, bottom row the two met
  c.log.slice(-40).forEach((row, i) => row.forEach((ok, k) => { g.fillStyle = ok ? "#5dffb0" : "#54304a"; g.fillRect(250 + i * 10, 528 + k * 10, 8, 8); }));
  g.font = "13px ui-monospace, monospace"; g.textAlign = "center"; g.fillStyle = "#e4d4ff";
  g.fillText("CONTACT \u00b7 no sign was given a meaning", 450, 520);
  g.restore();
}
