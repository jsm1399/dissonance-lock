import type { Segment } from "../strata/index.js";
import { fluxDensity, retain, shellEnergy, transmit } from "./laws.js";
import type { Laws } from "./laws.js";
import { TOL } from "./audit.js";
import type { RayAudit } from "./audit.js";

/**
 * EPOCHS: a regime change at one root time T. Only the FLUX-SIDE laws may change (dimension, Gauss law / spread,
 * absorption, noise): they govern the accounting of a pulse, never when it arrives, so accounting comes before order.
 *
 * A pulse launched before T and still travelling at T is split at the radius rc its shell has reached. Inside rc the
 * old laws applied, outside it the new ones. What happens AT rc is a law of its own, the JOIN:
 *  - "flux"   the flux density is continuous across the change. The shell area changes with the dimension, so the
 *             energy in flight JUMPS (created when the area grows, destroyed when it shrinks).
 *  - "energy" the energy in flight is continuous; the flux density jumps instead (a front in the field).
 * The Court only calls the first one a violation: energy is the conserved quantity, a flux step is just a front.
 */
export type Join = "flux" | "energy";

export interface FluxLaws {
  dim: number;
  loss: number;
  noise: number;
  gauss: Laws["gauss"];
  spread?: number;
  lossPow?: number;
  noisePow?: number;
}

/**
 * A FINITE-SPEED FRONT: the change starts at the point (x, y) (in the plane, hidden coordinates 0) at root time t and
 * spreads outward at `speed` (root length per root time); a point at distance d changes at t + d/speed. Absent = the
 * change is simultaneous in the root frame (the v1.42 claim). A pulse meets the front wherever its own arrival time
 * at a chord point equals that point's change time, so one pulse can cross the front zero, one or several times.
 */
export interface EpochFront { x: number; y: number; speed: number }

export interface EpochDef { t: number; join: Join; post: FluxLaws; front?: EpochFront }

export const FRONT_COORD_MAX = 100;
export const FRONT_SPEED_MIN = 0.1;
export const FRONT_SPEED_MAX = 1000;

export const EPOCH_TMIN = 5;
export const EPOCH_TMAX = 240;
/** A world carries its first change plus at most this many later ones (v1.55: regimes in sequence). */
export const EPOCH_LATER_MAX = 3;
/** Consecutive changes are at least this many root seconds apart. */
export const EPOCH_GAP = 1;

/** The flux-side part of a lawbook. */
export const fluxPart = (l: Laws): FluxLaws => ({
  dim: l.dim, loss: l.loss, noise: l.noise, gauss: l.gauss,
  ...(l.spread === undefined ? {} : { spread: l.spread }),
  ...(l.lossPow === undefined ? {} : { lossPow: l.lossPow }),
  ...(l.noisePow === undefined ? {} : { noisePow: l.noisePow }),
});

/** The laws after the change: the base's arrival-side laws (time, medium, path, limit) with the epoch's flux side. */
export function postLaws(base: Laws, ep: EpochDef): Laws {
  const { spread: _s, lossPow: _a, noisePow: _n, ...keep } = base;
  void _s; void _a; void _n;
  return { ...keep, ...ep.post };
}

export interface EpochNote {
  /** radius the shell had reached at the change (root length) */
  rc: number;
  join: Join;
  /** shell energy just before / just after the join, as booked by each regime */
  before: number;
  after: number;
  /** (after - before) / emitted: energy created (+) or destroyed (-) at the join itself */
  jump: number;
  /** how many times the pulse crossed the change (finite front, or several epochs; absent = once) */
  crossings?: number;
  /** several regimes: each seam the pulse crossed, in order (radius, join, energy jump relative to emitted, dimensions either side) */
  seams?: EpochSeam[];
}

export interface EpochSeam { rc: number; join: Join; jump: number; from: number; to: number }

export interface EpochAudit extends RayAudit { epoch?: EpochNote }

/** Split a chord's segments at distance s: [0, s) and [s, end). */
export function splitSegments(segs: readonly Segment[], s: number): [Segment[], Segment[]] {
  const a: Segment[] = [], b: Segment[] = [];
  let at = 0;
  for (const g of segs) {
    const end = at + g.length;
    if (end <= s) a.push(g);
    else if (at >= s) b.push(g);
    else {
      a.push({ domain: g.domain, length: s - at });
      b.push({ domain: g.domain, length: end - s });
    }
    at = end;
  }
  return [a, b];
}

const walk = (laws: Laws, segs: readonly Segment[], wells: ReadonlySet<string>, e0: number, fid0: number, absorbed: Record<string, number>, noiseBy: Record<string, number>) => {
  let e = e0, fid = fid0;
  for (const seg of segs) {
    if (seg.domain !== "root") {
      const after = e * transmit(laws, seg.length);
      absorbed[seg.domain] = (absorbed[seg.domain] ?? 0) + (e - after);
      e = after;
    }
    if (wells.has(seg.domain)) {
      const keep = retain(laws, seg.length);
      noiseBy[seg.domain] = (noiseBy[seg.domain] ?? 0) + fid * (1 - keep);
      fid *= keep;
    }
  }
  return { e, fid };
};

/**
 * Audit one pulse that crosses a law change: `rc` is how far its shell had travelled when the epoch struck.
 * rc >= r means it arrived before the change; rc <= 0 means it was launched after it (no join happens).
 */
export function auditEpoch(
  before: Laws, after: Laws, join: Join, segments: readonly Segment[], wells: ReadonlySet<string>, emitted: number, r: number, rc: number,
): EpochAudit {
  const single = (laws: Laws): RayAudit => {
    const absorbed: Record<string, number> = {}, noiseBy: Record<string, number> = {};
    const { e, fid } = walk(laws, segments, wells, emitted, 1, absorbed, noiseBy);
    const absorbedTotal = emitted - e;
    const flux = fluxDensity(laws, emitted, r) * (emitted > 0 ? e / emitted : 0);
    const delivered = shellEnergy(laws, flux, r);
    const residual = delivered + absorbedTotal - emitted;
    const rel = emitted > 0 ? residual / emitted : 0;
    return {
      r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
      verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
      intensity: flux, fidelity: fid, noiseBy,
    };
  };
  if (!(rc > 0)) return single(after);
  if (rc >= r) return single(before);

  const [segA, segB] = splitSegments(segments, rc);
  const absorbed: Record<string, number> = {}, noiseBy: Record<string, number> = {};
  const a = walk(before, segA, wells, emitted, 1, absorbed, noiseBy);
  // shell energy booked by the old regime at rc
  const fluxA = fluxDensity(before, emitted, rc) * (emitted > 0 ? a.e / emitted : 0);
  const shellA = shellEnergy(before, fluxA, rc);
  // the join
  const fluxB0 = join === "flux" ? fluxA : shellA / shellEnergy(after, 1, rc);
  const shellB0 = shellEnergy(after, fluxB0, rc);
  const b = walk(after, segB, wells, a.e, a.fid, absorbed, noiseBy);
  const survive = a.e > 0 ? b.e / a.e : 0;
  const flux = fluxB0 * (fluxDensity(after, 1, r) / fluxDensity(after, 1, rc)) * survive;
  const delivered = shellEnergy(after, flux, r);
  const absorbedTotal = emitted - b.e;
  const residual = delivered + absorbedTotal - emitted;
  const rel = emitted > 0 ? residual / emitted : 0;
  const jump = emitted > 0 ? (shellB0 - shellA) / emitted : 0;
  return {
    r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
    verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
    intensity: flux, fidelity: b.fid, noiseBy,
    epoch: { rc, join, before: shellA, after: shellB0, jump },
  };
}

/**
 * Audit one pulse whose chord crossed the change at the radii `cuts` (ascending, 0 < c < r). It starts in the new
 * regime if `startsNew`, and every cut switches regime (old <-> new) with the JOIN rule applied at that radius.
 * With one cut and startsNew = false this is exactly `auditEpoch`.
 */
export function auditCuts(
  before: Laws, after: Laws, join: Join, startsNew: boolean, cuts: readonly number[],
  segments: readonly Segment[], wells: ReadonlySet<string>, emitted: number, r: number,
): EpochAudit {
  const pts = cuts.filter((c) => c > 0 && c < r).sort((a, b) => a - b);
  let inNew = startsNew;
  const absorbed: Record<string, number> = {}, noiseBy: Record<string, number> = {};
  let e = emitted, fid = 1, s0 = 0, rest: readonly Segment[] = segments;
  let laws = inNew ? after : before;
  let flux = fluxDensity(laws, emitted, 0);
  let jump = 0, first: { rc: number; before: number; after: number } | null = null;
  const leg = (to: number): void => {
    const [a, b] = splitSegments(rest, to - s0);
    const w = walk(laws, a, wells, e, fid, absorbed, noiseBy);
    const survive = e > 0 ? w.e / e : 0;
    flux = flux * (fluxDensity(laws, 1, to) / fluxDensity(laws, 1, s0)) * survive;
    e = w.e; fid = w.fid; rest = b; s0 = to;
  };
  for (const c of pts) {
    leg(c);
    const next = inNew ? before : after;
    const shellA = shellEnergy(laws, flux, c);
    const fluxNew = join === "flux" ? flux : shellA / shellEnergy(next, 1, c);
    const shellB = shellEnergy(next, fluxNew, c);
    jump += emitted > 0 ? (shellB - shellA) / emitted : 0;
    if (!first) first = { rc: c, before: shellA, after: shellB };
    flux = fluxNew; laws = next; inNew = !inNew;
  }
  leg(r);
  const delivered = shellEnergy(laws, flux, r);
  const absorbedTotal = emitted - e;
  const residual = delivered + absorbedTotal - emitted;
  const rel = emitted > 0 ? residual / emitted : 0;
  return {
    r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
    verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
    intensity: flux, fidelity: fid, noiseBy,
    ...(first ? { epoch: { rc: first.rc, join, before: first.before, after: first.after, jump, crossings: pts.length } } : {}),
  };
}

/**
 * Where a pulse's chord meets a finite front. `trace` is the pulse's (chord distance, root time) per march step; a chord
 * point at distance s changes at T + |p(s) - origin| / speed. The pulse is in the OLD regime at s while it gets there
 * first. Returns the crossing radii (linear between steps) and whether the pulse starts in the new regime.
 */
export function frontCuts(
  trace: readonly (readonly [number, number])[], from: readonly number[], to: readonly number[], T: number, f: EpochFront,
  /** the point at distance s, when the path is not the straight chord */
  point?: (s: number) => readonly number[],
): { cuts: number[]; startsNew: boolean } {
  const D = Math.hypot(...from.map((v, i) => v - (to[i] ?? 0)));
  if (trace.length === 0) return { cuts: [], startsNew: false };
  const dir = from.map((v, i) => ((to[i] ?? 0) - v) / (D || 1));
  const g = (s: number, t: number): number => {
    let d2 = 0;
    const p = point?.(s);
    for (let i = 0; i < from.length; i++) { const o = i === 0 ? f.x : i === 1 ? f.y : 0, q = (p ? p[i] : from[i] + dir[i] * s) - o; d2 += q * q; }
    return t - (T + Math.sqrt(d2) / f.speed);
  };
  const cuts: number[] = [];
  let prev = g(trace[0][0], trace[0][1]);
  const startsNew = prev >= 0;
  for (let k = 1; k < trace.length; k++) {
    const cur = g(trace[k][0], trace[k][1]);
    if ((prev >= 0) !== (cur >= 0)) {
      const a = trace[k - 1][0], b = trace[k][0];
      cuts.push(a + ((b - a) * prev) / (prev - cur));
    }
    prev = cur;
  }
  return { cuts, startsNew };
}

/**
 * The join alone, with no path or absorption: a shell of radius rc carrying `emitted` energy under the old laws,
 * handed to the new ones. jump = relative energy created (+) or destroyed (-) at that instant. This is what the
 * Court sweeps: it depends only on the two lawbooks, the join rule and the radius.
 */
export function joinJump(before: Laws, after: Laws, join: Join, rc: number, emitted = 100): number {
  const fluxA = fluxDensity(before, emitted, rc);
  const shellA = shellEnergy(before, fluxA, rc);
  const fluxB0 = join === "flux" ? fluxA : shellA / shellEnergy(after, 1, rc);
  return (shellEnergy(after, fluxB0, rc) - shellA) / emitted;
}

export function validateEpoch(ep: EpochDef): string[] {
  const e: string[] = [];
  const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  if (!ep || typeof ep !== "object") return ["bad epoch"];
  if (!fin(ep.t) || ep.t < EPOCH_TMIN || ep.t > EPOCH_TMAX) e.push(`epoch time must be in [${EPOCH_TMIN},${EPOCH_TMAX}]`);
  if (ep.join !== "flux" && ep.join !== "energy") e.push("epoch join must be flux|energy");
  if (!ep.post || typeof ep.post !== "object") return [...e, "epoch needs a post-change lawbook"];
  if (ep.front !== undefined) {
    const f = ep.front;
    if (!f || typeof f !== "object") e.push("bad epoch front");
    else {
      if (!fin(f.x) || !fin(f.y) || f.x < 0 || f.y < 0 || f.x > FRONT_COORD_MAX || f.y > FRONT_COORD_MAX) e.push(`epoch front origin must be inside [0,${FRONT_COORD_MAX}]`);
      if (!fin(f.speed) || f.speed < FRONT_SPEED_MIN || f.speed > FRONT_SPEED_MAX) e.push(`epoch front speed must be in [${FRONT_SPEED_MIN},${FRONT_SPEED_MAX}]`);
    }
  }
  return e;
}

/**
 * Audit one pulse through SEVERAL regimes in sequence. `regimes[0]` is the base lawbook, `regimes[i]` the laws after
 * change i, `joins[i]` the rule at the seam between regimes i and i+1. The pulse is born in regime `start` (the
 * number of changes already struck at its launch) and crosses `cuts` (ascending radii) one seam after another.
 * With two regimes this is exactly `auditCuts`: the generalisation changes nothing for a single epoch.
 */
export function auditRegimes(
  regimes: readonly Laws[], joins: readonly Join[], start: number, cuts: readonly number[],
  segments: readonly Segment[], wells: ReadonlySet<string>, emitted: number, r: number,
): EpochAudit {
  const pts = cuts.filter((c) => c > 0 && c < r).sort((a, b) => a - b);
  const absorbed: Record<string, number> = {}, noiseBy: Record<string, number> = {};
  let idx = start, e = emitted, fid = 1, s0 = 0, rest: readonly Segment[] = segments;
  let laws = regimes[idx];
  let flux = fluxDensity(laws, emitted, 0);
  const seams: EpochSeam[] = [];
  const leg = (to: number): void => {
    const [a, b] = splitSegments(rest, to - s0);
    const w = walk(laws, a, wells, e, fid, absorbed, noiseBy);
    const survive = e > 0 ? w.e / e : 0;
    flux = flux * (fluxDensity(laws, 1, to) / fluxDensity(laws, 1, s0)) * survive;
    e = w.e; fid = w.fid; rest = b; s0 = to;
  };
  for (const c of pts) {
    if (idx + 1 >= regimes.length) break;
    leg(c);
    const next = regimes[idx + 1], join = joins[idx] ?? "flux";
    const shellA = shellEnergy(laws, flux, c);
    const fluxNew = join === "flux" ? flux : shellA / shellEnergy(next, 1, c);
    const shellB = shellEnergy(next, fluxNew, c);
    seams.push({ rc: c, join, jump: emitted > 0 ? (shellB - shellA) / emitted : 0, from: laws.dim, to: next.dim });
    flux = fluxNew; laws = next; idx++;
  }
  leg(r);
  const delivered = shellEnergy(laws, flux, r);
  const absorbedTotal = emitted - e;
  const residual = delivered + absorbedTotal - emitted;
  const rel = emitted > 0 ? residual / emitted : 0;
  const first = seams[0];
  return {
    r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
    verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
    intensity: flux, fidelity: fid, noiseBy,
    ...(first ? { epoch: {
      rc: first.rc, join: first.join, before: 0, after: 0, jump: seams.reduce((a, q) => a + q.jump, 0),
      ...(seams.length > 1 ? { crossings: seams.length } : {}), seams,
    } } : {}),
  };
}

/** The whole list of changes of a world, first one first: times strictly ascending (>= EPOCH_GAP apart), no front once there are several. */
export function validateEpochList(eps: readonly EpochDef[]): string[] {
  const e: string[] = [];
  if (eps.length > 1 + EPOCH_LATER_MAX) e.push(`too many law changes (at most ${1 + EPOCH_LATER_MAX})`);
  for (let i = 0; i < eps.length; i++) {
    const m = validateEpoch(eps[i]);
    e.push(...(eps.length > 1 ? m.map((x) => `change ${i + 1}: ${x}`) : m));
    if (m.length === 0 && eps.length > 1 && eps[i].front !== undefined) e.push(`change ${i + 1}: a front needs a single law change`);
    if (i > 0 && m.length === 0 && Number.isFinite(eps[i - 1]?.t) && !(eps[i].t >= eps[i - 1].t + EPOCH_GAP)) e.push(`change ${i + 1}: must come at least ${EPOCH_GAP} s after change ${i}`);
  }
  return e;
}
