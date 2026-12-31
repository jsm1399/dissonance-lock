// The first instrument: minds pool when your call reached each ear and solve for where, and how deep, you are.
// Assumes their clocks agree. It reads arrival times and ear places only, never your position.
import type { Mind, Post, World } from "./habitat.js";

export interface Ping { id: number; by: number; x: number; y: number; t: number; w?: number; ahead?: boolean }
export interface Spot { x: number; y: number; deep: number }
export interface Fix extends Spot { id: number; made: number; ears: [number, number][]; also?: Spot }
type Say = (m: Mind, text: string) => void;

const SITES: [number, number][] = [[120, 540], [780, 540], [780, 100], [120, 100], [450, 80]];

/** best place for the call, and a second place far from it if that fits about as well */
export function solve(ears: Ping[], c: number, ground = false): Spot & { also?: Spot } {
  const top = ground ? 0 : 240;
  const fit = (x: number, y: number, deep: number): Spot & { err: number } => {
    const sent = ears.map((e) => e.t * c - Math.hypot(x - e.x, y - e.y, deep - (e.w ?? 0)));
    const mean = sent.reduce((a, b) => a + b, 0) / sent.length;
    return { x, y, deep, err: Math.sqrt(sent.reduce((a, b) => a + (b - mean) ** 2, 0) / sent.length) };
  };
  const tries: (Spot & { err: number })[] = [];
  for (let x = 0; x <= 900; x += 15) for (let y = 0; y <= 640; y += 15) for (let deep = 0; deep <= top; deep += 15) tries.push(fit(x, y, deep));
  /** walk downhill from a grid point, so two places are compared at their true best */
  const settle = (from: Spot & { err: number }): Spot & { err: number } => {
    let at = from;
    for (const h of [7, 3, 1]) for (let moved = true, i = 0; moved && i < 60; i++) {
      moved = false;
      for (const [dx, dy, dd] of [[h, 0, 0], [-h, 0, 0], [0, h, 0], [0, -h, 0], [0, 0, h], [0, 0, -h]] as const) {
        const next = fit(Math.min(900, Math.max(0, at.x + dx)), Math.min(640, Math.max(0, at.y + dy)), Math.min(top, Math.max(0, at.deep + dd)));
        if (next.err < at.err) { at = next; moved = true; }
      }
    }
    return at;
  };
  const far = (a: Spot, b: Spot): boolean => Math.hypot(a.x - b.x, a.y - b.y, a.deep - b.deep) > 110;
  let best = settle(tries.reduce((a, b) => (b.err < a.err ? b : a)));
  let also: (Spot & { err: number }) | undefined;
  for (const s of tries) if (far(s, best) && (!also || s.err < also.err)) also = s;
  if (also) also = settle(also);
  if (also && also.err < best.err) [best, also] = [also, best];
  if (also && !far(also, best)) also = undefined;
  const twin = also && ((ears.length < 4 && !ground) || also.err < best.err + 6);
  return { x: best.x, y: best.y, deep: best.deep, ...(twin ? { also: { x: also!.x, y: also!.y, deep: also!.deep } } : {}) };
}

/** a mind holds one arrival time, its own or one it was told, and works the instrument when it has enough */
export function take(w: World, m: Mind, i: number, ping: Ping, posts: Post[], say: Say): void {
  if (ping.ahead) { foresee(w, m, ping, say); return; }
  const had = m.pings?.[0]?.id;
  if (had !== undefined && ping.id < had) return;
  if (had !== ping.id) m.pings = [];
  if (m.pings!.some((p) => p.by === ping.by)) return;
  m.pings!.push(ping);
  const n = m.pings!.length;
  if (n < 3 || m.belief === null || (w.mark && (w.mark.id > ping.id || (w.mark.id === ping.id && w.mark.ears.length >= n)))) return;
  const f = solve(m.pings!, m.belief);
  w.mark = { ...f, id: ping.id, made: w.t, ears: m.pings!.map((p) => [p.x, p.y]) };
  if (!f.also) { say(m, `our instrument finds you, ${f.deep ? `${f.deep} deep` : "on the ground"}`); return; }
  say(m, `${n} ears: you could be here, or there`);
  if (n > 3 || posts.some((p) => p.ear && !p.gone)) return;
  const clear = ([x, y]: [number, number]): number => Math.min(...m.pings!.map((p) => Math.hypot(p.x - x, p.y - y)));
  m.mast = SITES.reduce((a, b) => (clear(b) > clear(a) ? b : a));
  posts.push({ x: m.x, y: m.y, ear: true, held: i });
  say(m, "we need another ear. I will build one");
}

/** carry the new ear to its place; returns the pace, or null when not building */
export function raiseEar(w: World, m: Mind, i: number, dt: number, posts: Post[], say: Say): number | null {
  if (!m.mast) return null;
  const post = posts.find((p) => p.ear && p.held === i && !p.gone);
  if (!post) { delete m.mast; return null; }
  const [x, y] = m.mast, far = Math.hypot(x - m.x, y - m.y);
  m.heading = Math.atan2(y - m.y, x - m.x);
  post.x = m.x; post.y = m.y;
  if (far > 6) return Math.min(far, 40 * dt);
  delete post.held; delete m.mast;
  say(m, "our ear stands. Call again");
  return 0;
}

/** an appointment: the instrument's answer for a call whose stamp is still in the future */
export interface Meet { x: number; y: number; deep: number; also?: Spot; due: number; ears: number; goers: number[]; end?: "kept" | "broken"; ended?: number }
export const GRACE = 2.5, NEARBY = 70;
/** the places come from arrival times; the time comes from the stamp on the call */
function foresee(w: World, m: Mind, ping: Ping, say: Say): void {
  if (m.early?.[0]?.id !== ping.id) m.early = [];
  if (m.early!.some((p) => p.by === ping.by)) return;
  m.early!.push(ping);
  const n = m.early!.length, old = w.meet?.due === ping.id ? w.meet : undefined;
  if (n < 3 || m.belief === null || ping.id - w.t < 1 || old?.end || (old && old.ears >= n)) return;
  // with three ears depth cannot be told: they assume you will stand on their ground
  const f = solve(m.early!, m.belief, n < 4), goers: number[] = [];
  for (const s of [f, ...(f.also ? [f.also] : [])]) {
    const free = w.minds.map((o, i) => ({ o, i })).filter(({ o, i }) => !o.stood && !o.trip && !o.haul && !o.mast && !goers.includes(i))
      .sort((a, b) => Math.hypot(a.o.x - s.x, a.o.y - s.y) - Math.hypot(b.o.x - s.x, b.o.y - s.y))[0];
    if (!free) break;
    goers.push(free.i);
  }
  w.meet = { x: f.x, y: f.y, deep: f.deep, ...(f.also ? { also: f.also } : {}), due: ping.id, ears: n, goers };
  const names = goers.map((i) => w.minds[i]!.name).join(" and ");
  say(m, `a call you have not made, ${(ping.id - w.t).toFixed(0)}s ahead. ${names ? `${names} will meet you` : "We no longer go to meet futures"}`);
}
/** a goer walks to its place and waits; null when this mind has no appointment */
export function attend(w: World, m: Mind, i: number, dt: number): number | null {
  const a = w.meet, n = a && !a.end ? a.goers.indexOf(i) : -1;
  const s = n < 0 ? undefined : n === 0 ? a! : a!.also;
  if (!s) return null;
  const far = Math.hypot(s.x - m.x, s.y - m.y);
  if (far <= 15) return 0;
  m.heading = Math.atan2(s.y - m.y, s.x - m.x);
  return Math.min(far, 70 * dt);
}
/** you called: was it the call they heard coming? Being kept wins back every mind that was stood up */
export function honour(w: World, x: number, y: number, deep: number, say: Say): void {
  const a = w.meet;
  if (!a || a.end || Math.abs(w.t - a.due) > GRACE) return;
  if (![a, ...(a.also ? [a.also] : [])].some((s) => Math.hypot(s.x - x, s.y - y) <= NEARBY && Math.abs(s.deep - deep) < 100)) return;
  a.end = "kept"; a.ended = w.t;
  for (const m of w.minds) { delete m.stood; delete m.forks; }
  for (const i of a.goers) say(w.minds[i]!, "you came, as your call said you would");
}
/** the hour passed in silence: the call you undid belongs to the other reality, not this one */
export function lapse(w: World, say: Say): void {
  const a = w.meet;
  if (!a || a.end || w.t <= a.due + GRACE) return;
  a.end = "broken"; a.ended = w.t;
  for (const i of a.goers) { const m = w.minds[i]!; m.stood = true; m.forks = true; say(m, "the call never came. A future heard is not owed"); }
}
