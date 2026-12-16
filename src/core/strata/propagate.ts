import type { StrataTree } from "./tree.js";
import type { Vec } from "./vec.js";
import { vadd, vsub, vscale, vdist, vaxpy } from "./vec.js";

export interface Site { domain: string; pos: Vec }
export interface MarchOptions { maxStep?: number; minStep?: number; maxSteps?: number; /** also record the (chord distance, root time) of every step */ trace?: boolean }
/** A stretch of the chord spent inside one domain (root length units). Consecutive, in march order. */
export interface Segment { domain: string; length: number }
export interface Arrival { rootTime: number; localTime: number; crossed: string[]; steps: number; segments: Segment[]; /** (chord distance, root time) per step, from (0, emission) to (D, arrival); only with opts.trace */ trace?: [number, number][] }

/**
 * Straight-chord causal march. Adaptive: steps bisect at domain boundaries (error <= minStep),
 * midpoint (RK2) speed sampling in time. Straight chord => upper bound on true (Fermat) arrival.
 * Domains smaller than maxStep can be skipped; default maxStep = min(D/256, finestRadius/4).
 */
export function march(
  tree: StrataTree, from: Site, tEmitLocal: number, to: Site, opts: MarchOptions = {},
): Arrival {
  const a = tree.toRootPos(from.domain, from.pos);
  const b = tree.toRootPos(to.domain, to.pos);
  let t = tree.toRootTime(from.domain, tEmitLocal);
  const D = vdist(a, b);
  const dir = vscale(vsub(b, a), D > 0 ? 1 / D : 0);
  const at = (s: number): Vec => vaxpy(a, dir, s);

  const maxStep = opts.maxStep ?? Math.min(D / 256, tree.finestRadius() / 4);
  const minStep = opts.minStep ?? maxStep / 4096;
  const maxSteps = opts.maxSteps ?? 1_000_000;

  const crossed: string[] = [tree.domainAt(a).id];
  const segments: Segment[] = [];
  const trace: [number, number][] | undefined = opts.trace ? [[0, t]] : undefined;
  let s = 0, h = maxStep, steps = 0;

  while (D - s > 1e-12 * D) {
    if (++steps > maxSteps) throw new Error("march: maxSteps exceeded (scale ratio too extreme for fixed maxStep)");
    const ds = Math.min(h, D - s);
    const p0 = at(s);
    const d0 = tree.domainAt(p0);
    if (tree.domainAt(at(s + ds)) !== d0 && ds > minStep) { h = ds / 2; continue; }
    const v0 = tree.speedAt(p0, t);
    const vm = tree.speedAt(at(s + ds / 2), t + ds / (2 * v0));
    t += ds / vm;
    s += ds;
    h = maxStep;
    if (trace) trace.push([s, t]);
    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg.domain === d0.id) lastSeg.length += ds;
    else segments.push({ domain: d0.id, length: ds });
    const id = tree.domainAt(at(s)).id;
    if (crossed[crossed.length - 1] !== id) crossed.push(id);
  }
  return { rootTime: t, localTime: tree.toLocalTime(to.domain, t), crossed, steps, segments, ...(trace ? { trace } : {}) };
}

/**
 * Distance a wavefront has reached along unit root-direction `dir` by root time tNow,
 * emitted from root position a at root time t0. Fixed-step midpoint march (visual/analytic use).
 */
export function reach(
  tree: StrataTree, a: Vec, dir: Vec, t0: number, tNow: number, maxDist: number, step: number,
): number {
  if (tNow <= t0) return 0;
  let s = 0, t = t0;
  while (s < maxDist) {
    const v0 = tree.speedAt(vadd(a, vscale(dir, s)), t);
    const vm = tree.speedAt(vadd(a, vscale(dir, s + step / 2)), t + step / (2 * v0));
    const dt = step / vm;
    if (t + dt >= tNow) return s + (step * (tNow - t)) / dt;
    t += dt;
    s += step;
  }
  return maxDist;
}

/** 2D wavefront polygon (root coords): n rays from the emission point. */
export function wavefront(
  tree: StrataTree, from: Site, tEmitLocal: number, tNowRoot: number,
  n: number, maxDist: number, step = 1,
): Vec[] {
  const a = tree.toRootPos(from.domain, from.pos);
  const t0 = tree.toRootTime(from.domain, tEmitLocal);
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const th = (2 * Math.PI * i) / n;
    const dir: Vec = [Math.cos(th), Math.sin(th), ...Array.from({ length: tree.dim - 2 }, () => 0)];
    out.push(vadd(a, vscale(dir, reach(tree, a, dir, t0, tNowRoot, maxDist, step))));
  }
  return out;
}

export interface ArrivalField {
  /** bent fields only: the cell each cell was reached from (-1 = straight from the source) */
  prev?: Int32Array;
  n: number;
  /** row-major n*n arrival root-times; cell (i,j) centre = min + (i+.5, j+.5) * span / n */
  values: Float64Array;
  tmin: number;
  tmax: number;
}

/**
 * Arrival-time field of one emission over a 2D root-coordinate box (the "causal landscape").
 * Straight-chord march per cell, so it is an upper bound on true arrival (see `march`).
 */
export function arrivalField(
  tree: StrataTree, from: Site, tEmitLocal: number, min: Vec, max: Vec, n: number, opts: MarchOptions = {},
): ArrivalField {
  const values = new Float64Array(n * n);
  let tmin = Infinity, tmax = -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p: Vec = [
        min[0] + ((i + 0.5) * (max[0] - min[0])) / n, min[1] + ((j + 0.5) * (max[1] - min[1])) / n,
        ...Array.from({ length: tree.dim - 2 }, () => 0),
      ];
      const t = march(tree, from, tEmitLocal, { domain: "root", pos: p }, opts).rootTime;
      values[j * n + i] = t;
      if (t < tmin) tmin = t;
      if (t > tmax) tmax = t;
    }
  }
  return { n, values, tmin, tmax };
}

/**
 * The z=0 plane's section of a wavefront from an emitter that may sit OFF the plane (a higher-dimensional tree).
 * For each in-plane direction, bisect the radius at which the causal arrival equals `tNowRoot`.
 * Returns null while the shell has not yet touched the plane. Assumes arrival grows with in-plane distance.
 */
export function sliceWavefront(
  tree: StrataTree, from: Site, tEmitLocal: number, tNowRoot: number, n: number, maxDist: number, iters = 7,
): Vec[] | null {
  const a = tree.toRootPos(from.domain, from.pos);
  const zeros = Array.from({ length: tree.dim - 2 }, () => 0);
  const arrive = (s: number, th: number): number =>
    march(tree, from, tEmitLocal, { domain: "root", pos: [a[0] + s * Math.cos(th), a[1] + s * Math.sin(th), ...zeros] }, { maxStep: 1.5 }).rootTime;
  if (arrive(0, 0) > tNowRoot) return null;
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const th = (2 * Math.PI * i) / n;
    let lo = 0, hi = maxDist;
    if (arrive(hi, th) <= tNowRoot) lo = hi;
    else for (let k = 0; k < iters; k++) { const mid = (lo + hi) / 2; if (arrive(mid, th) <= tNowRoot) lo = mid; else hi = mid; }
    out.push([a[0] + lo * Math.cos(th), a[1] + lo * Math.sin(th)]);
  }
  return out;
}
