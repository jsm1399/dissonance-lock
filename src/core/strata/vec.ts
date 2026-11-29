export type Vec = readonly number[];
export const vzero = (n: number): Vec => Array.from({ length: n }, () => 0);
/** Plain loops over a preallocated array (no closures): identical arithmetic to map, markedly faster in the march. */
export const vadd = (a: Vec, b: Vec): Vec => { const n = a.length, o = new Array<number>(n); for (let i = 0; i < n; i++) o[i] = a[i] + b[i]; return o; };
export const vsub = (a: Vec, b: Vec): Vec => { const n = a.length, o = new Array<number>(n); for (let i = 0; i < n; i++) o[i] = a[i] - b[i]; return o; };
export const vscale = (a: Vec, k: number): Vec => { const n = a.length, o = new Array<number>(n); for (let i = 0; i < n; i++) o[i] = a[i] * k; return o; };
/** a + dir * s in one allocation (same arithmetic as vadd(a, vscale(dir, s))). */
export const vaxpy = (a: Vec, dir: Vec, s: number): Vec => { const n = a.length, o = new Array<number>(n); for (let i = 0; i < n; i++) o[i] = a[i] + dir[i] * s; return o; };
/** Plain loops: the march calls these millions of times, and the summation order is the same as a reduce from 0. */
export const vdot = (a: Vec, b: Vec): number => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
export const vlen = (a: Vec): number => Math.sqrt(vdot(a, a));
export const vdist = (a: Vec, b: Vec): number => {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
};
