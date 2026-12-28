/** The Inhabitants: a small world whose minds learn one law (how fast signals travel) only from what reaches them. */
export const W = 900, H = 640;
export interface Pulse { x: number; y: number; t0: number; r: number; yours: boolean; heard: number[] }
export interface Memory { t: number; text: string }
export interface Mind {
  name: string; hue: string; blur: number; x: number; y: number; heading: number;
  seen: number[]; doubt: number[]; belief: number | null; count: number; shock: number; log: Memory[];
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
const fits = (v: number, to: number, m: Mind): boolean => Math.abs(v - to) <= to * Math.max(0.04, 3.5 * m.blur);

function remember(w: World, m: Mind, text: string): void {
  m.log.push({ t: w.t, text });
  if (m.log.length > 9) m.log.shift();
}

/** one observation: a single odd one is doubted, two that agree with each other overturn the belief */
export function observe(w: World, m: Mind, v: number): void {
  m.count++;
  const say = (n: number): string => n.toFixed(0);
  if (m.belief === null) {
    m.seen = [v];
    remember(w, m, `first guess: signals travel ${say(v)}`);
  } else if (fits(v, m.belief, m)) {
    if (m.doubt.length) remember(w, m, `${say(m.doubt[0]!)} was a fluke; ${say(m.belief)} holds`);
    m.doubt = [];
    m.seen = [...m.seen.slice(-11), v];
  } else if (m.doubt.length && fits(v, m.doubt[0]!, m)) {
    const now = mean([m.doubt[0]!, v]);
    remember(w, m, `I was wrong. ${say(m.belief)} is now ${say(now)}`);
    m.seen = [m.doubt[0]!, v];
    m.doubt = [];
  } else {
    m.shock = w.t;
    remember(w, m, `surprised: got ${say(v)}, expected ${say(m.belief)}`);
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
      observe(w, m, d / (took * (1 + err)));
    });
  }
  w.pulses = w.pulses.filter((p) => p.r < 1150);
}
