/** The thrown planet as it looks in their sky. Thin lens: the mass is 1 away, the orbit radius is REACH; angles in radians. */
import { theirPull } from "./wormhole.js";

export const REACH = 0.6, TILT = 8 * Math.PI / 180;
const SIZE = 2.6 * Math.PI / 180, DEG = 180 / Math.PI;
/** px, py: true direction from the mass; f: share of the bending its light picks up (0 in front of the mass) */
export interface Body { px: number; py: number; beta: number; f: number; rad: number; gone: boolean; }

export function body(path: ReadonlyArray<readonly [number, number]>, part: number): Body {
  const at = Math.max(0, Math.min(1, part)) * (path.length - 1), i = Math.floor(at), a = path[i]!, b = path[Math.min(path.length - 1, i + 1)]!;
  const x = a[0] + (b[0] - a[0]) * (at - i), y = a[1] + (b[1] - a[1]) * (at - i);
  const side = REACH * x, up = -REACH * y * Math.sin(TILT), depth = REACH * y * Math.cos(TILT), far = 1 + depth;
  const h = Math.hypot(side, up), beta = Math.atan2(h, far);
  return { px: h ? beta * side / h : 0, py: h ? beta * up / h : 0, beta, f: depth > 0 ? depth / far : 0, rad: SIZE / Math.max(0.15, far), gone: far < 0.15 };
}
/** direction of a sky point seen from the mass: [angle off it, unit x, unit y] */
export function aim(lon: number, lat: number): [number, number, number] {
  const c = Math.cos(lat / DEG), x = c * Math.sin(lon / DEG), y = Math.sin(lat / DEG), z = c * Math.cos(lon / DEG), h = Math.hypot(x, y) || 1;
  return [Math.max(1e-6, Math.acos(Math.max(-1, Math.min(1, -z)))), x / h, y / h];
}
/** does the ray seen at th end on the planet? pull = bending at th; where the weak-field formula breaks down stays black */
export function hits(th: number, ux: number, uy: number, pull: number, p: Body): boolean {
  if (p.gone || (p.f > 0 && th - pull < -0.6)) return false;
  const from = th - pull * p.f, dx = from * ux - p.px, dy = from * uy - p.py;
  return dx * dx + dy * dy < p.rad * p.rad;
}
/** angles from the mass of the images of a point at the planet's centre: same side first, then the far side */
export function images(p: Body, bend: number, dim: number): number[] {
  if (p.f === 0 || bend === 0) return [p.beta];
  return [p.beta, -p.beta].flatMap((want) => {
    let lo = 1e-6, hi = 3;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (m - p.f * theirPull(m, bend, dim) < want) lo = m; else hi = m; }
    return lo - theirPull(lo, bend, dim) < -0.6 ? [] : [lo];
  });
}
export function seenLine(p: Body, bend: number, dim: number): string {
  const deg = (v: number): string => `${(v * DEG).toFixed(1)}°`;
  if (p.gone) return "It has flown past you.";
  if (bend === 0) return `Their mass bends no light: you see it where it is, ${deg(p.beta)} from the mass.`;
  if (p.f === 0) return `In front of the mass: you see it where it is, ${deg(p.beta)} from the mass.`;
  const seen = images(p, bend, dim);
  if (!seen.length) return "Hidden: its light would pass where the formula breaks down.";
  if (seen.length === 2 && p.beta < p.rad) return `Almost straight behind: its light wraps round the mass into a ring about ${deg((seen[0]! + seen[1]!) / 2)} in radius.`;
  if (seen.length === 2) return `Behind the mass: you see it TWICE, ${deg(seen[0]!)} out and ${deg(seen[1]!)} out on the other side. It is really ${deg(p.beta)} out.`;
  return `Behind the mass: its light is bent, so you see it ${deg(seen[0]!)} out. It is really ${deg(p.beta)} out.`;
}

const STEP = 0.0008, pulls = new Map<string, Float64Array>();
/** how much light reaches you, against no bending: the area of all images of the planet's disc over its own area */
export function brightness(p: Body, bend: number, dim: number): number {
  if (p.gone) return 1;
  let table = pulls.get(`${bend},${dim}`);
  if (!table) pulls.set(`${bend},${dim}`, table = Float64Array.from({ length: 3750 }, (_, i) => theirPull((i + 0.5) * STEP, bend, dim)));
  let sum = 0;
  for (let i = 0; i < table.length; i++) {
    const th = (i + 0.5) * STEP, pull = table[i]!;
    if (p.f > 0 && th - pull < -0.6) continue;
    const a = Math.abs(th - pull * p.f);
    if (a + p.beta <= p.rad) sum += th;
    else if (Math.abs(a - p.beta) < p.rad) sum += th * Math.acos(Math.max(-1, Math.min(1, (a * a + p.beta * p.beta - p.rad * p.rad) / (2 * a * p.beta)))) / Math.PI;
  }
  return 2 * sum * STEP / (p.rad * p.rad);
}
export function lightCurve(path: ReadonlyArray<readonly [number, number]>, bend: number, dim: number): number[] {
  return Array.from({ length: 401 }, (_, i) => brightness(body(path, i / 400), bend, dim));
}
export function curveLine(values: number[], bend: number): string {
  const top = Math.max(...values), low = Math.min(...values);
  if (bend === 0) return "Flat: a mass that bends no light cannot be found this way.";
  if (low < 0.95) return `It FADES to ×${low.toFixed(2)} as well as flaring to ×${top.toFixed(1)}. An ordinary mass in our sky never dims a star like that.`;
  return `It flares to ×${top.toFixed(1)}. A rise and fall like this is how dark masses are found.`;
}
/** brightness against planet time; ours = the same flight under our gravity, faint */
export function drawCurve(g: CanvasRenderingContext2D, values: number[], ours: number[], part: number): void {
  const w = 300, h = 90, top = 1.1 * Math.max(1.5, ...values, ...ours);
  const y = (v: number): number => h - 4 - (h - 20) * v / top;
  g.clearRect(0, 0, w, h);
  const line = (v: number[], colour: string): void => {
    g.strokeStyle = colour; g.beginPath();
    v.forEach((n, i) => { if (i) g.lineTo(i * w / (v.length - 1), y(n)); else g.moveTo(0, y(n)); });
    g.stroke();
  };
  line([1, 1], "#566a78"); line(ours, "#8a8f99"); line(values, "#8dffc8");
  g.fillStyle = "#ffd278"; g.beginPath(); g.arc(part * w, y(values[Math.round(part * (values.length - 1))]!), 4, 0, 2 * Math.PI); g.fill();
  g.font = "11px monospace"; g.fillText("BRIGHTNESS over planet time (grey: ours)", 2, 11);
}
