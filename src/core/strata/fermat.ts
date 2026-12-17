import type { StrataTree } from "./tree.js";
import type { Vec } from "./vec.js";
import { march } from "./propagate.js";
import type { ArrivalField, Segment, Site } from "./propagate.js";

/**
 * Bent (Fermat) propagation: earliest-arrival field of one emission, found by a time-dependent
 * Dijkstra over a 2D grid with a 32-neighbour stencil. Unlike `march` (one straight chord, an
 * upper bound) this lets the signal detour around slow regions and through fast ones, so
 * wavefronts refract. Edge times integrate ds/dt = v(x,t) with midpoint steps, which keeps the
 * graph FIFO: a later departure never arrives earlier, so Dijkstra is exact on the graph.
 * Accuracy is limited by the cell size (domains thinner than a cell can be skipped).
 */
const STENCIL: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2],
  [3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [1, -3], [-1, 3], [-1, -3],
  [3, 2], [3, -2], [-3, 2], [-3, -2], [2, 3], [2, -3], [-2, 3], [-2, -3],
];

class MinHeap {
  private t: number[] = [];
  private id: number[] = [];
  get size(): number { return this.t.length; }
  push(time: number, node: number): void {
    let i = this.t.length;
    this.t.push(time); this.id.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.t[p] <= time) break;
      this.t[i] = this.t[p]; this.id[i] = this.id[p];
      i = p;
    }
    this.t[i] = time; this.id[i] = node;
  }
  pop(): [number, number] {
    const rt = this.t[0], rid = this.id[0];
    const lt = this.t.pop() as number, lid = this.id.pop() as number;
    const n = this.t.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && this.t[c + 1] < this.t[c]) c++;
        if (this.t[c] >= lt) break;
        this.t[i] = this.t[c]; this.id[i] = this.id[c];
        i = c;
      }
      this.t[i] = lt; this.id[i] = lid;
    }
    return [rt, rid];
  }
}

/** Travel time along the straight edge a->b starting at root time t0. */
function edgeTime(tree: StrataTree, a: Vec, b: Vec, t0: number, maxStep: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(len / maxStep));
  const ds = len / n;
  let t = t0;
  for (let i = 0; i < n; i++) {
    const f0 = (i * ds) / len, fm = ((i + 0.5) * ds) / len;
    const p0: Vec = [a[0] + dx * f0, a[1] + dy * f0];
    const pm: Vec = [a[0] + dx * fm, a[1] + dy * fm];
    const v0 = tree.speedAt(p0, t);
    const vm = tree.speedAt(pm, t + ds / (2 * v0));
    t += ds / vm;
  }
  return t - t0;
}

/**
 * Earliest-arrival field over a box, same layout as `arrivalField` (cell centres), but with bent paths.
 * `step` bounds the integration step along an edge (default: one cell).
 */
export function fermatField(
  tree: StrataTree, from: Site, tEmitLocal: number, min: Vec, max: Vec, n: number, step?: number,
): ArrivalField {
  const cw = (max[0] - min[0]) / n, ch = (max[1] - min[1]) / n;
  const maxStep = step ?? Math.min(cw, ch);
  const src = tree.toRootPos(from.domain, from.pos);
  const t0 = tree.toRootTime(from.domain, tEmitLocal);
  const centre = (i: number, j: number): Vec => [min[0] + (i + 0.5) * cw, min[1] + (j + 0.5) * ch];
  const dist = new Float64Array(n * n).fill(Infinity);
  const done = new Uint8Array(n * n);
  const prev = new Int32Array(n * n).fill(-1);
  const heap = new MinHeap();

  // seed: the cells around the source, reached straight from it
  const si = Math.floor((src[0] - min[0]) / cw), sj = Math.floor((src[1] - min[1]) / ch);
  for (let j = sj - 1; j <= sj + 1; j++) for (let i = si - 1; i <= si + 1; i++) {
    if (i < 0 || j < 0 || i >= n || j >= n) continue;
    const c = centre(i, j);
    const t = t0 + edgeTime(tree, src, c, t0, maxStep);
    const k = j * n + i;
    if (t < dist[k]) { dist[k] = t; heap.push(t, k); }
  }
  while (heap.size > 0) {
    const [t, k] = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    const i = k % n, j = (k - i) / n;
    const a = centre(i, j);
    for (const [di, dj] of STENCIL) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
      const nk = nj * n + ni;
      if (done[nk]) continue;
      const nt = t + edgeTime(tree, a, centre(ni, nj), t, maxStep);
      if (nt < dist[nk]) { dist[nk] = nt; prev[nk] = k; heap.push(nt, nk); }
    }
  }
  let tmin = Infinity, tmax = -Infinity;
  for (const v of dist) { if (v < tmin) tmin = v; if (v > tmax) tmax = v; }
  return { n, values: dist, tmin, tmax, prev };
}

/** Bilinear sample of a field at root position p (clamped to the box). */
export function sampleField(f: ArrivalField, min: Vec, max: Vec, p: Vec): number {
  const gx = Math.min(f.n - 1, Math.max(0, ((p[0] - min[0]) / (max[0] - min[0])) * f.n - 0.5));
  const gy = Math.min(f.n - 1, Math.max(0, ((p[1] - min[1]) / (max[1] - min[1])) * f.n - 0.5));
  const i = Math.min(f.n - 2, Math.floor(gx)), j = Math.min(f.n - 2, Math.floor(gy));
  const fx = gx - i, fy = gy - j;
  const v = (a: number, b: number) => f.values[b * f.n + a];
  return (v(i, j) * (1 - fx) + v(i + 1, j) * fx) * (1 - fy) + (v(i, j + 1) * (1 - fx) + v(i + 1, j + 1) * fx) * fy;
}

/** The bent route to p as points after the source: cell centres back-tracked from the earliest cell around p, then p. */
export function traceRoute(f: ArrivalField, min: Vec, max: Vec, p: Vec): Vec[] {
  const n = f.n, cw = (max[0] - min[0]) / n, ch = (max[1] - min[1]) / n;
  const cell = (v: number) => Math.min(n - 2, Math.max(0, Math.floor(v - 0.5)));
  const i = cell((p[0] - min[0]) / cw), j = cell((p[1] - min[1]) / ch);
  let k = j * n + i;
  for (const q of [k + 1, k + n, k + n + 1]) if (f.values[q] < f.values[k]) k = q;
  const out: Vec[] = [p];
  for (; k >= 0 && f.prev; k = f.prev[k]) out.unshift([min[0] + ((k % n) + 0.5) * cw, min[1] + (Math.floor(k / n) + 0.5) * ch]);
  return out;
}

export interface BentRoute {
  /** points after the source, ending at the receiver (root coords) */
  via: Vec[];
  /** the whole polyline, source first */
  points: Vec[];
  segments: Segment[];
  /** (distance along the route, root time) per march step */
  trace: [number, number][];
  length: number;
}

/**
 * The route to p as a taut polyline. The back-tracked grid route zig-zags (only certain headings exist), which would
 * overstate its length, so waypoints are skipped wherever going straight takes no longer. Each leg is then marched.
 */
export function bentRoute(tree: StrataTree, f: ArrivalField, min: Vec, max: Vec, from: Site, tEmitLocal: number, p: Vec): BentRoute {
  const src = tree.toRootPos(from.domain, from.pos);
  const pts: Vec[] = [[src[0], src[1]], ...traceRoute(f, min, max, p)];
  const leg = (a: Vec, b: Vec, t: number) => march(tree, { domain: "root", pos: a }, t, { domain: "root", pos: b }, { maxStep: 1, trace: true });
  const t0 = tree.toRootTime(from.domain, tEmitLocal);
  const at = [t0];
  for (let i = 1; i < pts.length; i++) at.push(leg(pts[i - 1], pts[i], at[i - 1]).rootTime);
  const points: Vec[] = [pts[0]], segments: Segment[] = [], trace: [number, number][] = [[0, t0]];
  let t = t0, length = 0;
  for (let a = 0; a < pts.length - 1;) {
    let best = a + 1, m = leg(pts[a], pts[best], t);
    for (let j = a + 2; j < pts.length; j++) {
      const q = leg(pts[a], pts[j], t);
      if (q.rootTime - t > at[j] - at[a] + 1e-3) break;
      best = j; m = q;
    }
    for (const [s, when] of (m.trace ?? []).slice(1)) trace.push([length + s, when]);
    for (const s of m.segments) {
      const last = segments[segments.length - 1];
      if (last && last.domain === s.domain) last.length += s.length; else segments.push({ ...s });
    }
    length += Math.hypot(pts[best][0] - pts[a][0], pts[best][1] - pts[a][1]);
    points.push(pts[best]);
    t = m.rootTime; a = best;
  }
  return { via: points.slice(1), points, segments, trace, length };
}

/** Distance covered along a traced route by root time T (0 before launch, the whole length after arrival). */
export function coveredAt(trace: readonly (readonly [number, number])[], T: number): number {
  if (trace.length === 0 || T <= trace[0][1]) return 0;
  for (let i = 1; i < trace.length; i++) {
    const [s0, t0] = trace[i - 1], [s1, t1] = trace[i];
    if (T <= t1) return s0 + ((s1 - s0) * (T - t0)) / (t1 - t0 || 1);
  }
  return trace[trace.length - 1][0];
}

/** The point at distance s along a polyline. */
export function pointAlong(points: readonly Vec[], s: number): Vec {
  let left = Math.max(0, s);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= d && d > 0) return [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d];
    left -= d;
  }
  return points[points.length - 1];
}

/** Marching-squares contour of a field at `level`: line segments [x1,y1,x2,y2] in root coordinates. */
export function contour(f: ArrivalField, min: Vec, max: Vec, level: number): [number, number, number, number][] {
  const n = f.n, cw = (max[0] - min[0]) / n, ch = (max[1] - min[1]) / n;
  const out: [number, number, number, number][] = [];
  const X = (i: number) => min[0] + (i + 0.5) * cw, Y = (j: number) => min[1] + (j + 0.5) * ch;
  const at = (i: number, j: number) => f.values[j * n + i];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const v = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const px = [X(i), X(i + 1), X(i + 1), X(i)], py = [Y(j), Y(j), Y(j + 1), Y(j + 1)];
    const pts: [number, number][] = [];
    for (let e = 0; e < 4; e++) {
      const a = e, b = (e + 1) % 4;
      if ((v[a] < level) !== (v[b] < level)) {
        const u = (level - v[a]) / (v[b] - v[a]);
        pts.push([px[a] + (px[b] - px[a]) * u, py[a] + (py[b] - py[a]) * u]);
      }
    }
    if (pts.length === 2) out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
    else if (pts.length === 4) { out.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]); out.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]); }
  }
  return out;
}
