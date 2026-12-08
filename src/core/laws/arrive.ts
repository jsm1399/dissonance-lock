import { LIMIT_MAX } from "./laws.js";
import type { Laws, MediumLaw, TimeLaw } from "./laws.js";

/**
 * ARRIVAL-SIDE LAW CHANGES. Epochs (epoch.ts) switch only the FLUX side of a world, because that is pure accounting.
 * TIME, MEDIUM and LIMIT decide WHEN a pulse arrives, so changing them mid-run reshapes causality itself. One change,
 * at one root time t, may switch any subset of the three:
 *  - TIME   local <-> global. Before/after t the domain clocks drift (local) or all run at the root rate (global).
 *           The clock maps stay continuous: only the rate switches, at the parent time that corresponds to t.
 *  - MEDIUM strata <-> uniform. In a uniform regime every point carries the root speed times its clock rate, no shear.
 *  - LIMIT  the declared speed ceiling the Court audits: a number, or null = no declared limit after t.
 * A pulse in flight when t strikes is not split: it simply keeps marching, and its speed at each step is the speed of
 * the regime in force AT THAT ROOT TIME. Two pulses of one source on one chord are therefore never reordered by a
 * change (same-source order is preserved), but pulses from different sources can be.
 */
export interface ArriveDef {
  t: number;
  /** root time the change is undone (absent = permanent) */
  until?: number;
  time?: TimeLaw;
  medium?: MediumLaw;
  /** number = new ceiling (x root speed); null = ceiling lifted; absent = unchanged */
  limit?: number | null;
}

export const ARRIVE_TMIN = 5;
export const ARRIVE_TMAX = 240;

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Human-readable problems; empty array = valid. `base` (when known) lets us insist that something really changes. */
export function validateArrive(a: unknown, base?: Laws): string[] {
  if (!a || typeof a !== "object") return ["arrive: not an object"];
  const x = a as ArriveDef;
  const e: string[] = [];
  if (!fin(x.t) || x.t < ARRIVE_TMIN || x.t > ARRIVE_TMAX) e.push(`arrive: t must be in [${ARRIVE_TMIN},${ARRIVE_TMAX}]`);
  if (x.until !== undefined && (!fin(x.until) || x.until < x.t + 1 || x.until > ARRIVE_TMAX)) e.push(`arrive: until must be in [t+1,${ARRIVE_TMAX}]`);
  if (x.time !== undefined && x.time !== "local" && x.time !== "global") e.push("arrive: time must be local|global");
  if (x.medium !== undefined && x.medium !== "strata" && x.medium !== "uniform") e.push("arrive: medium must be strata|uniform");
  if (x.limit !== undefined && x.limit !== null && (!fin(x.limit) || x.limit <= 0 || x.limit > LIMIT_MAX)) e.push(`arrive: limit must be null or in (0,${LIMIT_MAX}]`);
  if (x.time === undefined && x.medium === undefined && x.limit === undefined) e.push("arrive: nothing changes");
  else if (base && e.length === 0) {
    const same = (x.time === undefined || x.time === base.time) && (x.medium === undefined || x.medium === base.medium)
      && (x.limit === undefined || (x.limit === null ? base.limit === undefined : x.limit === base.limit));
    if (same) e.push("arrive: nothing changes");
  }
  return e;
}

/** The arrival-side laws before and after the change (limit undefined = none declared). */
export function arriveRegimes(base: Laws, a: ArriveDef | undefined): { time: TimeLaw; medium: MediumLaw; limit: number | undefined }[] {
  const before = { time: base.time, medium: base.medium, limit: base.limit };
  if (!a) return [before];
  return [before, {
    time: a.time ?? base.time, medium: a.medium ?? base.medium,
    limit: a.limit === undefined ? base.limit : a.limit === null ? undefined : a.limit,
  }];
}

/** The declared speed ceiling in force at root time t (undefined = none). */
export const limitAt = (base: Laws, a: ArriveDef | undefined, t: number): number | undefined => {
  const r = arriveRegimes(base, a);
  return a && t >= a.t && (a.until === undefined || t < a.until) ? r[1].limit : r[0].limit;
};

export const ARRIVE_LIMIT_STEPS = [1.5, 2, 4];

/** Short tag for a change, e.g. "TIME→GLOBAL · LIMIT ×2". */
export function arriveTag(a: ArriveDef): string {
  const p: string[] = [];
  if (a.time !== undefined) p.push(`TIME→${a.time.toUpperCase()}`);
  if (a.medium !== undefined) p.push(`MEDIUM→${a.medium.toUpperCase()}`);
  if (a.limit !== undefined) p.push(a.limit === null ? "LIMIT→OFF" : `LIMIT→×${a.limit}`);
  if (a.until !== undefined) p.push(`undone t${Math.round(a.until)}`);
  return p.join(" · ");
}
