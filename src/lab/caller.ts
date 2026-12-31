/** Something neither you nor the minds made. It turns about a hidden point, facing where you are, or where you were.
 *  The minds get only what reaches them: your calls and its calls, each with a place and an instant. */
import type { World, Mind } from "./habitat.js";

export type Spot = [number, number];
export interface Caller {
  cx: number; cy: number; late: boolean; next: number; trail: [number, number, number][];
  mine?: { p: Spot; t: number }; pivot?: Spot; test?: { now: Spot; then: Spot; t: number };
  at?: Spot; lit?: number; won?: number; over?: number; line?: string;
}
export const LAG = 12, EVERY = 4, WAKE = 15, APART = 100, HIT = 45;
const gap = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const turn = (c: Spot, p: Spot): Spot => [2 * c[0] - p[0], 2 * c[1] - p[1]];

export function wake(w: World): Caller {
  const s = w.seed;
  return { cx: 410 + s % 81, cy: 290 + Math.floor(s / 81) % 61, late: Math.floor(s / 7) % 2 === 1, next: w.t + WAKE, trail: [] };
}

/** where it calls from, when it is due */
export function utter(w: World): Spot | null {
  const c = w.caller, you = w.you;
  if (!c || !you) return null;
  if (!c.trail.length || w.t - c.trail[c.trail.length - 1]![0] >= 0.5) c.trail = [...c.trail.filter((q) => w.t - q[0] < LAG + 2), [w.t, you.x, you.y]];
  if (w.t < c.next) return null;
  c.next = w.t + EVERY;
  const past = [...c.trail].reverse().find((q) => q[0] <= w.t - LAG) ?? c.trail[0]!;
  return c.at = turn([c.cx, c.cy], c.late ? [past[1], past[2]] : [you.x, you.y]);
}

export function heardYou(w: World, x: number, y: number, t0: number, muse: (m: Mind, s: string) => void): void {
  const c = w.caller;
  if (!c || c.won !== undefined || c.at === undefined) return;
  if (!c.pivot) { if (!c.mine || t0 > c.mine.t) c.mine = { p: [x, y], t: t0 }; return; }
  if (c.test || !c.mine || gap([x, y], c.mine.p) < APART) return;
  c.test = { now: turn(c.pivot, [x, y]), then: turn(c.pivot, c.mine.p), t: t0 };
  c.mine = { p: [x, y], t: t0 };
  muse(w.minds[0]!, "it faces where you ARE. Watch my mark");
  muse(w.minds[1]!, "it faces where you WERE. Watch my mark");
}

export function heardIt(w: World, x: number, y: number, t0: number, muse: (m: Mind, s: string) => void): void {
  const c = w.caller;
  if (!c || c.won !== undefined || !c.mine || t0 <= c.mine.t) return;
  if (!c.pivot) {
    c.pivot = [(c.mine.p[0] + x) / 2, (c.mine.p[1] + y) / 2];
    w.minds.forEach((m) => muse(m, "it stands across from you. Call far off"));
    return;
  }
  const q = c.test;
  if (!q || t0 <= q.t) return;
  const now = gap([x, y], q.now) < HIT, then = gap([x, y], q.then) < HIT;
  if (now === then) {
    delete c.pivot; delete c.test;
    w.minds.forEach((m) => muse(m, "neither mark. Its centre was wrong"));
    c.line = "Both predictions failed. The minds start again.";
    c.over = w.t;
    return;
  }
  c.won = now ? 0 : 1;
  c.over = w.t;
  const name = w.minds[c.won]!.name, other = w.minds[1 - c.won]!.name;
  c.line = `${name}'s prediction came true, ${other}'s failed: it turns to where you ${now ? "are" : `were ${LAG}s ago`}.`;
  muse(w.minds[c.won]!, "it came to my mark. I have its law");
  muse(w.minds[1 - c.won]!, "not at my mark. I was wrong");
}

/** the two who disagree go and stand by their marks */
export function chase(w: World, m: Mind, i: number, dt: number): number | undefined {
  const q = w.caller?.test;
  if (!q || i > 1 || (w.caller!.won !== undefined && w.t - w.caller!.over! > 20)) return undefined;
  const to = i ? q.then : q.now, far = Math.hypot(to[0] - m.x, to[1] - m.y);
  m.heading = Math.atan2(to[1] - m.y, to[0] - m.x);
  return far > 30 ? 40 * dt : 0;
}
