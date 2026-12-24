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
