/** Free fall into a non-spinning black hole, dropped from rest at r0. Units GM/c². */
export const fallRadius = (r0: number, eta: number): number => r0 / 2 * (1 + Math.cos(eta));
/** the faller's own time since letting go */
export const fallTime = (r0: number, eta: number): number => Math.sqrt(r0 ** 3 / 8) * (eta + Math.sin(eta));
/** far-sky angle seen by the faller at angle psi from "straight at the hole"; null = black. Holds inside the horizon too. */
export function fallSky(r: number, r0: number, psi: number): number | null {
  const E = Math.sqrt(1 - 2 / r0), S = Math.sqrt(Math.max(0, 2 / r - 2 / r0)), c = Math.cos(psi);
  if (E - S * c <= 0) return null;
  let u = 1 / r, v = (E * c - S) / (r * Math.max(1e-6, Math.sin(psi))), phi = 0;
  while (phi < 4 * Math.PI) {
    if (v > 0 && u > 1 / 3) return null;
    const h = Math.min(0.04, 0.02 * (u + 0.3) / (Math.abs(v) + 1e-9)), a = 3 * u * u - u;
    const next = u + h * v + h * h * a / 2;
    if (next <= 0) return Math.PI - phi - h * u / (u - next);
    v += h * (a + 3 * next * next - next) / 2; u = next; phi += h;
  }
  return null;
}
/** received/sent frequency of far light. r0 null = hovering; else falling from rest at r0, psi from "straight at the hole" */
export function shift(r: number, r0: number | null, psi: number): number {
  if (r0 === null) return 1 / Math.sqrt(1 - 2 / r);
  return 1 / (Math.sqrt(1 - 2 / r0) - Math.sqrt(Math.max(0, 2 / r - 2 / r0)) * Math.cos(psi));
}
/** colour of a glowing (blackbody) source of temperature T kelvin seen shifted by g; brightness compressed to fit a screen */
export function seen(base: readonly number[], g: number, T: number): number[] {
  const c = [610, 550, 465].map((nm, i) => { const x = 1.43878e7 / (nm * T); return base[i] * Math.expm1(x) / Math.expm1(x / g); });
  const m = Math.max(...c, 1e-9), k = 255 / m * Math.min(1, Math.pow(m / 255, 0.3));
  return c.map((v) => v * k);
}
