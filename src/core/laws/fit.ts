import type { GaussLaw } from "./laws.js";
import { DIM_MAX, DIM_MIN } from "./laws.js";

/**
 * Law inference: what can an observer who only MEASURES learn about the rules of its world?
 *
 * Intensity from a point source falls as r^-n and is absorbed exp(-loss x length inside domains):
 *   ln I = a - n ln r - loss x L
 * A least-squares fit over many probe positions recovers n and loss exactly. But n alone cannot say which law
 * produced it: n = D-1 (Gauss holds in D dims), n = D (leaky, in D dims), n = D-2 (runaway, in D dims) all give the
 * same number. Several different universes are indistinguishable from intensity alone; telling them apart needs an
 * independent measurement of D (a hidden-axis detector) or an energy audit. `consistentLaws` lists them.
 */
export interface FitSample {
  /** distance from the source */
  r: number;
  /** measured flux density */
  intensity: number;
  /** root length of the path spent inside domains */
  inside: number;
}

export interface SpreadFit {
  /** spreading exponent: intensity ~ r^-n */
  n: number;
  /** absorption per unit length inside domains; null when the samples never crossed a domain (not measurable) */
  loss: number | null;
  /** rms of the log-intensity misfit (0 for a world that follows these laws) */
  rms: number;
  samples: number;
}

/** Solve the small normal equations by Gaussian elimination with partial pivoting. null if singular. */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

export function fitSpreading(samples: readonly FitSample[]): SpreadFit | null {
  const s = samples.filter((x) => x.r > 0 && x.intensity > 0 && Number.isFinite(x.intensity));
  if (s.length < 6) return null;
  const y = s.map((x) => Math.log(x.intensity)), lr = s.map((x) => Math.log(x.r)), L = s.map((x) => x.inside);
  const withLoss = Math.max(...L) - Math.min(...L) > 1e-6;
  const cols = withLoss ? [s.map(() => 1), lr, L] : [s.map(() => 1), lr];
  const k = cols.length;
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => cols[i].reduce((a, v, q) => a + v * cols[j][q], 0)));
  const b = cols.map((c) => c.reduce((a, v, q) => a + v * y[q], 0));
  const x = solve(A, b);
  if (!x) return null;
  let ss = 0;
  for (let q = 0; q < s.length; q++) {
    const pred = x[0] + x[1] * lr[q] + (withLoss ? x[2] * L[q] : 0);
    ss += (y[q] - pred) ** 2;
  }
  return { n: -x[1], loss: withLoss ? -x[2] : null, rms: Math.sqrt(ss / s.length), samples: s.length };
}

export interface LawGuess { dim: number; gauss: GaussLaw }

/** Every (dimension, Gauss law) that spreads like r^-n. Gauss "holds" is the only one that conserves energy. */
export function consistentLaws(n: number, tol = 0.05): LawGuess[] {
  const out: LawGuess[] = [];
  for (let dim = DIM_MIN; dim <= DIM_MAX; dim++) {
    if (Math.abs(n - (dim - 1)) <= tol) out.push({ dim, gauss: "holds" });
    if (Math.abs(n - dim) <= tol) out.push({ dim, gauss: "leaky" });
    if (Math.abs(n - Math.max(0, dim - 2)) <= tol) out.push({ dim, gauss: "runaway" });
  }
  return out.sort((a, b) => (a.gauss === "holds" ? 0 : 1) - (b.gauss === "holds" ? 0 : 1) || a.dim - b.dim);
}

// ---------------------------------------------------------------- echo-speed map and noise

/** Least squares through the origin for any number of columns; null if singular. */
export function lsq(cols: readonly (readonly number[])[], y: readonly number[]): number[] | null {
  const k = cols.length;
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => cols[i].reduce((a, v, q) => a + v * cols[j][q], 0)));
  const b = cols.map((c) => c.reduce((a, v, q) => a + v * y[q], 0));
  return solve(A, b);
}

export interface DelaySample {
  /** chord length from the source */
  D: number;
  /** measured flight time */
  lag: number;
  /** chord length spent inside each domain (root is the remainder) */
  per: Readonly<Record<string, number>>;
}

export interface DelayFit {
  /** echo speed in the open (root) medium */
  c: number;
  /** speed inside each domain crossed, relative to the open medium (1 = same, 3 = three times faster) */
  speeds: { domain: string; factor: number }[];
  rms: number;
}

/**
 * Echo-speed map. lag = D/c + sum_d delta_d x L_d, so a regression on the length spent in each domain gives every
 * domain's extra delay per unit length, hence its speed relative to the open medium. Clock domains speed echoes up,
 * shear wells slow them; what an observer sees depends on the laws of time and of the medium.
 */
export function fitDelay(samples: readonly DelaySample[]): DelayFit | null {
  if (samples.length < 8) return null;
  const ids = [...new Set(samples.flatMap((s) => Object.keys(s.per).filter((k) => s.per[k] > 1e-9)))].sort();
  const cols = [samples.map((s) => s.D), ...ids.map((id) => samples.map((s) => s.per[id] ?? 0))];
  const lag = samples.map((s) => s.lag);
  const x = lsq(cols, lag);
  if (!x || !(x[0] > 0)) return null;
  const a = x[0];
  let ss = 0;
  for (let q = 0; q < samples.length; q++) {
    const pred = cols.reduce((acc, c, i) => acc + c[q] * x[i], 0);
    ss += (lag[q] - pred) ** 2;
  }
  const speeds = ids.map((domain, i) => ({ domain, factor: a + x[i + 1] > 0 ? a / (a + x[i + 1]) : Infinity }));
  return { c: 1 / a, speeds, rms: Math.sqrt(ss / samples.length) };
}

/** Information loss per unit length inside wells, from fidelity = exp(-noise x length): fit through the origin. */
export function fitNoise(samples: readonly { fidelity: number; well: number }[]): number | null {
  let num = 0, den = 0;
  for (const s of samples) {
    if (!(s.fidelity > 0)) continue;
    num += s.well * Math.log(s.fidelity);
    den += s.well * s.well;
  }
  return den > 1e-9 ? -num / den : null;
}

// ---------------------------------------------------------------- measured exponents of the absorption and information laws

/** Exponents tried when measuring how a law depends on stretch length (1 is the additive law). */
export const POW_GRID = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

/** Per-sample lengths of the separate stretches a path spent inside domains (or wells). */
export interface PartsSample { r: number; intensity: number; parts: readonly number[] }

/** Distinct total path lengths needed before a length exponent can be told from a different loss rate. */
const identifiable = (totals: readonly number[]): boolean => Math.max(...totals) - Math.min(...totals) > 1e-3 * Math.max(1, ...totals);

/**
 * Spreading + absorption with a MEASURED length exponent: ln I = a - n ln r - loss x sum(stretch^p). Tries every p on
 * POW_GRID and keeps the one with the smallest misfit; p = 1 wins every tie, and when the lengths do not vary enough to
 * tell exponents apart the answer stays p = 1. Unlike fitSpreading, the loss estimate is not biased by a non-additive law.
 */
export function fitAbsorption(samples: readonly PartsSample[]): (SpreadFit & { pow: number }) | null {
  const at = (p: number) => fitSpreading(samples.map((s) => ({ r: s.r, intensity: s.intensity, inside: s.parts.reduce((a, x) => a + Math.pow(x, p), 0) })));
  const lin = at(1);
  if (!lin || lin.loss === null) return lin ? { ...lin, pow: 1 } : null;
  if (lin.rms < 1e-9 || !identifiable(samples.map((s) => s.parts.reduce((a, x) => a + x, 0)))) return { ...lin, pow: 1 };
  let best = lin, bp = 1;
  for (const p of POW_GRID) {
    const f = p === 1 ? lin : at(p);
    if (f && f.rms < best.rms - 1e-9) { best = f; bp = p; }
  }
  return { ...best, pow: bp };
}

/** Information fidelity law, measured: fidelity = exp(-noise x sum(stretch^q)) over stretches inside wells. null: no well crossed. */
export function fitNoisePow(samples: readonly { fidelity: number; parts: readonly number[] }[]): { noise: number; pow: number } | null {
  const s = samples.filter((x) => x.fidelity > 0 && x.parts.length > 0);
  if (s.length < 2) return null;
  const at = (q: number) => {
    const S = s.map((x) => x.parts.reduce((a, v) => a + Math.pow(v, q), 0)), y = s.map((x) => Math.log(x.fidelity));
    const den = S.reduce((a, v) => a + v * v, 0);
    if (den < 1e-9) return null;
    const noise = -S.reduce((a, v, i) => a + v * y[i], 0) / den;
    const rms = Math.sqrt(S.reduce((a, v, i) => a + (y[i] + noise * v) ** 2, 0) / s.length);
    return { noise, rms };
  };
  const lin = at(1);
  if (!lin) return null;
  if (lin.rms < 1e-9 || !identifiable(s.map((x) => x.parts.reduce((a, v) => a + v, 0)))) return { noise: lin.noise, pow: 1 };
  let best = lin, bq = 1;
  for (const q of POW_GRID) {
    const f = q === 1 ? lin : at(q);
    if (f && f.rms < best.rms - 1e-9) { best = f; bq = q; }
  }
  return { noise: best.noise, pow: bq };
}
