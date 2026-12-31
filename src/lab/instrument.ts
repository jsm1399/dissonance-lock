// The first instrument: minds pool when your call reached each ear and solve for where, and how deep, you are.
// Assumes their clocks agree. It reads arrival times and ear places only, never your position.
import type { Mind, Post, World } from "./habitat.js";

export interface Ping { id: number; by: number; x: number; y: number; t: number }
export interface Spot { x: number; y: number; deep: number }
export interface Fix extends Spot { id: number; made: number; ears: [number, number][]; also?: Spot }
type Say = (m: Mind, text: string) => void;

const SITES: [number, number][] = [[120, 540], [780, 540], [780, 100], [120, 100], [450, 80]];

/** best place for the call, and a second place far from it if that fits about as well */
export function solve(ears: Ping[], c: number): Spot & { also?: Spot } {
  const tries: (Spot & { err: number })[] = [];
  for (let x = 0; x <= 900; x += 15) for (let y = 0; y <= 640; y += 15) for (let deep = 0; deep <= 240; deep += 15) {
    const sent = ears.map((e) => e.t * c - Math.hypot(x - e.x, y - e.y, deep));
    const mean = sent.reduce((a, b) => a + b, 0) / sent.length;
    tries.push({ x, y, deep, err: Math.sqrt(sent.reduce((a, b) => a + (b - mean) ** 2, 0) / sent.length) });
  }
  const best = tries.reduce((a, b) => (b.err < a.err ? b : a));
  let also: (Spot & { err: number }) | undefined;
  for (const s of tries) if (Math.hypot(s.x - best.x, s.y - best.y, s.deep - best.deep) > 110 && (!also || s.err < also.err)) also = s;
  const twin = also && (ears.length < 4 || also.err < best.err + 4);
  return { x: best.x, y: best.y, deep: best.deep, ...(twin ? { also: { x: also!.x, y: also!.y, deep: also!.deep } } : {}) };
}

/** a mind holds one arrival time, its own or one it was told, and works the instrument when it has enough */
export function take(w: World, m: Mind, i: number, ping: Ping, posts: Post[], say: Say): void {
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
