/** Ellis wormhole: ds² = -dt² + dl² + (l² + a²)dΩ². Lengths in throat radii (a = 1); side +1 is home, -1 the other sky. */

/** Carlson's RF, for exact elliptic integrals */
function rf(x: number, y: number, z: number): number {
  for (let i = 0; i < 18; i++) {
    const k = Math.sqrt(x * y) + Math.sqrt(y * z) + Math.sqrt(z * x);
    x = (x + k) / 4; y = (y + k) / 4; z = (z + k) / 4;
  }
  return Math.sqrt(3 / (x + y + z));
}
export const ellipK = (m: number): number => rf(0, 1 - m, 1);
/** incomplete F(u|m) for 0 <= u <= π */
export function ellipF(u: number, m: number): number {
  if (u > Math.PI / 2) return 2 * ellipK(m) - ellipF(Math.PI - u, m);
  const s = Math.sin(u), c = Math.cos(u);
  return s * rf(c * c, 1 - m * s * s, 1);
}
/** Ray seen at angle th from "into the throat" by a viewer at l. sweep = angle the ray goes round the centre. */
export function wormRay(l: number, th: number): { side: 1 | -1; sweep: number } {
  const b = Math.sqrt(l * l + 1) * Math.sin(th), s = Math.cos(th) < 0 ? 1 : -1, u = Math.PI / 2 - Math.atan(s * l);
  if (b < 1) return { side: s, sweep: b * ellipF(u, b * b) };
  const m = 1 / (b * b) * (1 - 1e-12), f = ellipF(Math.asin(Math.min(1, b * Math.sin(u))), m);
  return s * l > 0 ? { side: s, sweep: f } : { side: -s as 1 | -1, sweep: 2 * ellipK(m) - f };
}
/** bending of a ray from far away that passes at distance b > 1 and does not go through */
export const wormBend = (b: number): number => 2 * ellipK(1 / (b * b)) - Math.PI;
/** share of the whole sky filled by the far side, for a viewer at l */
export function otherShare(l: number): number {
  const edge = Math.asin(1 / Math.sqrt(l * l + 1)), through = (1 - Math.cos(edge)) / 2;
  return l >= 0 ? through : 1 - through;
}
/** negative mass-energy needed to hold a throat of radius a metres, in Suns */
export const exoticSuns = (a: number): number => Math.PI * 8.98755e16 * a / (2 * 6.6743e-11) / 1.989e30;

/** colour of a sky direction (degrees). Both skies are invented. */
export function wormSky(side: 1 | -1, lon: number, lat: number): number[] {
  const cell = side > 0 ? 5 : 4, L = ((lon % 360) + 360) % 360, cx = Math.floor(L / cell), cy = Math.floor(lat / cell);
  const h = Math.sin(cx * 127.1 + cy * 311.7 + (side > 0 ? 0 : 74.7)) * 43758.5453, seed = h - Math.floor(h);
  const c = Math.cos(lat / 57.2958), dx = (((lon % cell) + cell) % cell - cell / 2) * c, dy = ((lat % cell) + cell) % cell - cell / 2;
  const star = seed > 0.55 && Math.hypot(dx, dy) < 0.2 + seed * 0.6;
  if (side > 0) {
    if (star) return [255, 225, 170];
    const line = Math.abs(((lon % 30) + 30) % 30 - 15) > 14.6 || Math.abs(((lat % 30) + 30) % 30 - 15) > 14.6;
    return line ? [40, 120, 130] : [4, 7, 16];
  }
  if (star) return seed > 0.85 ? [255, 255, 255] : [170, 205, 255];
  const a = L / 57.2958, off = lat - 24 * Math.sin(a + 0.7) - 5 * Math.sin(3 * a);
  const band = Math.exp(-off * off / 260) * (0.75 + 0.25 * Math.sin(7 * a + off / 6)), haze = 0.5 + 0.5 * Math.sin(2 * a) * c;
  return [34 + 200 * band + 20 * haze, 8 + 90 * band * band + 6 * haze, 40 + 70 * band + 30 * (1 - haze)];
}

/** Their gravity: light bending by one dark mass in the other sky, as a multiple of ours, (1+γ)/2. The mass is invented. */
export const THEIR_LAWS: readonly [string, number][] = [["AS OURS", 1], ["DOUBLE", 2], ["NONE", 0], ["HALF", 0.5]];
const D = Math.PI / 180, PULL = 20 * D * Math.tan(10 * D);
/** space dimensions the other universe can be given */
export const THEIR_SPACES: readonly number[] = [3, 4, 5, 2];
/** bend angle (radians) at angle th from the mass: falls as 1/distance^(dim-2); all dims agree at 10° */
export function theirPull(th: number, bend: number, dim: number): number {
  const t = Math.tan(th / 2);
  return bend * PULL / t * Math.pow(Math.tan(5 * D) / t, dim - 3);
}
/** angular radius of the ring (degrees): solves θ·tan(θ/2) = bend·PULL, 20° under our law */
export function ringDeg(bend: number, dim = 3): number {
  let lo = 0, hi = 3;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (m < theirPull(m, bend, dim)) lo = m; else hi = m; }
  return lo / D;
}
/** other sky with the mass dead ahead (lon 180, lat 0) and a galaxy exactly behind it */
export function theirSky(lon: number, lat: number, bend: number, dim = 3): number[] {
  const c = Math.cos(lat * D), x = c * Math.sin(lon * D), y = Math.sin(lat * D), z = c * Math.cos(lon * D);
  const h = Math.hypot(x, y) || 1, th = Math.max(1e-6, Math.acos(Math.max(-1, Math.min(1, -z))));
  const from = th - theirPull(th, bend, dim);
  if (from < -0.6) return [0, 0, 0];
  if (Math.abs(from) < 4 * D) return [255, 205, 95];
  const s = Math.sin(from);
  return wormSky(-1, Math.atan2(s * x / h, -Math.cos(from)) / D, Math.asin(Math.max(-1, Math.min(1, s * y / h))) / D);
}
