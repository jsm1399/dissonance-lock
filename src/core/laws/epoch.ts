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

export interface EpochDef { t: number; join: Join; post: FluxLaws }

export const EPOCH_TMIN = 5;
export const EPOCH_TMAX = 240;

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
}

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
  return e;
}
