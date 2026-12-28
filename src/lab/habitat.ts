/** The Inhabitants: a small world whose minds learn one law (how fast signals travel) only from what reaches them. */
export const W = 900, H = 640;
export interface Pulse { x: number; y: number; t0: number; r: number; yours: boolean; heard: number[] }
export interface Memory { t: number; text: string }
export interface Mind {
  name: string; hue: string; blur: number; x: number; y: number; heading: number;
  seen: number[]; doubt: number[]; belief: number | null; count: number; shock: number; log: Memory[];
  /** seconds the last arrival missed its prediction (negative: early), and that miss in units of this mind's own sensing error */
  miss?: number; surprise?: number;
}
export interface World { t: number; speed: number; next: number; seed: number; pulses: Pulse[]; minds: Mind[] }
export const BEACONS: [number, number][] = [[110, 110], [790, 180], [380, 560]];
export const SPEEDS = [53, 80, 120, 180, 270];

export function createWorld(seed = 1): World {
  const mind = (name: string, hue: string, blur: number, x: number, y: number, heading: number): Mind =>
    ({ name, hue, blur, x, y, heading, seen: [], doubt: [], belief: null, count: 0, shock: -99, log: [] });
  return { t: 0, speed: 120, next: 0, seed, pulses: [], minds: [
    mind("Ivo", "#8fe3ff", 0.01, 300, 250, 0.4), mind("Sel", "#ffc46b", 0.03, 620, 400, 2.6),
    mind("Orun", "#d7a6ff", 0.06, 520, 130, 4.4),
  ] };
}

function random(w: World): number { w.seed = (w.seed * 48271) % 2147483647; return w.seed / 2147483647; }
const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
/** how far an arrival after `took` seconds over `d` misses the prediction of speed `to`, in sensing errors */
const off = (took: number, d: number, to: number, m: Mind): number =>
  Math.abs(took - d / to) / ((d / to) * Math.max(0.04 / 3.5, m.blur));
const fits = (took: number, d: number, to: number, m: Mind): boolean => off(took, d, to, m) <= 3.5;

/** when the mind expects the next beacon signal it has not yet felt (null: no belief or nothing on the way) */
export function expected(w: World, m: Mind): number | null {
  if (m.belief === null) return null;
  const i = w.minds.indexOf(m);
  const due = w.pulses.filter((p) => !p.yours && !p.heard.includes(i))
    .map((p) => p.t0 + Math.hypot(m.x - p.x, m.y - p.y) / m.belief!);
  return due.length ? Math.min(...due) : null;
}

function remember(w: World, m: Mind, text: string): void {
  m.log.push({ t: w.t, text });
  if (m.log.length > 9) m.log.shift();
}

/** one observation: a single odd one is doubted, two that agree with each other overturn the belief */
export function observe(w: World, m: Mind, v: number, d = 120): void {
  const took = d / v;
  m.count++;
  if (m.belief !== null) { m.miss = took - d / m.belief; m.surprise = off(took, d, m.belief, m); }
  const say = (n: number): string => n.toFixed(0);
  if (m.belief === null) {
    m.seen = [v];
    remember(w, m, `first guess: signals travel ${say(v)}`);
  } else if (fits(took, d, m.belief, m)) {
    if (m.doubt.length) remember(w, m, `${say(m.doubt[0]!)} was a fluke; ${say(m.belief)} holds`);
    m.doubt = [];
    m.seen = [...m.seen.slice(-11), v];
  } else if (m.doubt.length && fits(took, d, m.doubt[0]!, m)) {
    const now = mean([m.doubt[0]!, v]);
    remember(w, m, `I was wrong. ${say(m.belief)} is now ${say(now)}`);
    m.seen = [m.doubt[0]!, v];
    m.doubt = [];
  } else {
    m.shock = w.t;
    remember(w, m, `came ${Math.abs(m.miss!).toFixed(1)}s ${m.miss! < 0 ? "early" : "late"}: ${say(v)}, not ${say(m.belief)}`);
    m.doubt = [v];
  }
  m.belief = mean(m.seen);
}

export function send(w: World, x: number, y: number, yours = false): void {
  w.pulses.push({ x, y, t0: w.t, r: 0, yours, heard: [] });
}

export function step(w: World, dt: number): void {
  w.t += dt;
  while (w.t >= w.next) {
    const b = BEACONS[Math.round(w.next / 1.4) % BEACONS.length]!;
    send(w, b[0], b[1]);
    w.next += 1.4;
  }
  for (const m of w.minds) {
    m.heading += (random(w) - 0.5) * dt * 2;
    m.x += Math.cos(m.heading) * 9 * dt;
    m.y += Math.sin(m.heading) * 9 * dt;
    if (m.x < 60 || m.x > W - 60 || m.y < 60 || m.y > H - 60) m.heading = Math.atan2(H / 2 - m.y, W / 2 - m.x);
  }
  for (const p of w.pulses) {
    p.r += w.speed * dt;
    w.minds.forEach((m, i) => {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (p.heard.includes(i) || p.r < d) return;
      p.heard.push(i);
      if (d < 60) return; // too close to time
      const took = w.t - (p.r - d) / w.speed - p.t0;
      const err = (random(w) + random(w) + random(w) - 1.5) * 2 * m.blur;
      observe(w, m, d / (took * (1 + err)), d);
    });
  }
  w.pulses = w.pulses.filter((p) => p.r < 1150);
}
