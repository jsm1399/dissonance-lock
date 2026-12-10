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
/**
 * FRONT (v1.61): the change does not strike everywhere at once. It starts at (x, y) of the plane at root time t and spreads at
 * `speed` root length per root time, so a point at distance d meets the new regime at t + d/speed, and the undo (`until`) spreads
 * the same way from the same origin. Hidden axes of a bulk world count in d (the origin lies in the plane). Equivalent statement:
 * the regime in force at (p, t) is the regime a simultaneous change would have at the RETARDED time t - d(p)/speed.
 * A clock domain is one clock, so its TIME switches when the front reaches its centre; MEDIUM switches point by point.
 */
export interface ArriveFront { x: number; y: number; speed: number }

export interface ArriveDef {
  /** stable designation (ALPHA, BETA ...): given once a world carries several edits, so an era tag keeps naming the same edit */
  name?: string;
  t: number;
  /** root time the change is undone (absent = permanent) */
  until?: number;
  time?: TimeLaw;
  medium?: MediumLaw;
  /** number = new ceiling (x root speed); null = ceiling lifted; absent = unchanged */
  limit?: number | null;
  /** absent = the change strikes everywhere at once (v1.56 behaviour) */
  front?: ArriveFront;
}

export const ARRIVE_FRONT_MIN = 0.1;
export const ARRIVE_FRONT_MAX = 1000;
export const ARRIVE_FRONT_BOX = 100;

/** Delay (root time) before the front of `a` reaches point p: distance from the origin (hidden coordinates count) over its speed. 0 without a front. */
export function frontShift(a: Pick<ArriveDef, "front">, p: readonly number[]): number {
  const f = a.front;
  if (!f) return 0;
  let s = 0;
  for (let i = 0; i < p.length; i++) { const d = p[i] - (i === 0 ? f.x : i === 1 ? f.y : 0); s += d * d; }
  return Math.sqrt(s) / f.speed;
}

/** The edit list as one point p lives it: every time (strike and undo) pushed back by the front's delay, the front dropped. No fronts = the list itself. */
export function arriveAtPoint(edits: readonly ArriveDef[], p: readonly number[]): ArriveDef[] {
  if (!edits.some((a) => a.front)) return edits as ArriveDef[];
  return edits.map((a) => {
    if (!a.front) return a;
    const sh = frontShift(a, p), { front: _f, ...rest } = a;
    return { ...rest, t: a.t + sh, ...(a.until === undefined ? {} : { until: a.until + sh }) };
  });
}

/** The declared ceiling in force at point p at root time t (the front, if any, reaches p late). */
export const limitAtPoint = (base: Laws, edits: readonly ArriveDef[], p: readonly number[], t: number): number | undefined => limitAt(base, arriveAtPoint(edits, p), t);

/** The largest front delay over the plane [0,100]^2 (its farthest corner): from this moment every point has changed. */
export function frontReach(a: Pick<ArriveDef, "front">): number {
  const f = a.front;
  if (!f) return 0;
  return Math.max(...[[0, 0], [ARRIVE_FRONT_BOX, 0], [0, ARRIVE_FRONT_BOX], [ARRIVE_FRONT_BOX, ARRIVE_FRONT_BOX]].map((c) => frontShift(a, c)));
}

export const ARRIVE_TMIN = 5;
export const ARRIVE_TMAX = 240;

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Several edits: they strike in time order, each undone (if at all) before the next strikes, at least ARRIVE_GAP apart. */
export const ARRIVE_MAX = 4;
export const ARRIVE_GAP = 1;
export const ARRIVE_NAMES = ["ALPHA", "BETA", "GAMMA", "DELTA"];
const NAME_RE = /^[A-Z][A-Z0-9-]{0,9}$/;

/** The arrival-side laws in force at some moment. limit undefined = no declared ceiling. */
export interface ArriveRegime { time: TimeLaw; medium: MediumLaw; limit: number | undefined }

export const baseRegime = (base: Laws): ArriveRegime => ({ time: base.time, medium: base.medium, limit: base.limit });

/** Edits are absolute: each names the value a knob takes from t on; knobs it does not name carry over from the regime in force. */
export const applyEdit = (r: ArriveRegime, a: ArriveDef): ArriveRegime => ({
  time: a.time ?? r.time, medium: a.medium ?? r.medium,
  limit: a.limit === undefined ? r.limit : a.limit === null ? undefined : a.limit,
});

/** A single def, a list, or nothing -> a list. */
export const arriveList = (a: ArriveDef | readonly ArriveDef[] | undefined): readonly ArriveDef[] => (a === undefined ? [] : Array.isArray(a) ? a : [a as ArriveDef]);

/** True when `a` changes nothing relative to the regime `r` it strikes on. */
export const changesNothing = (a: ArriveDef, r: ArriveRegime): boolean =>
  (a.time === undefined || a.time === r.time) && (a.medium === undefined || a.medium === r.medium)
  && (a.limit === undefined || (a.limit === null ? r.limit === undefined : a.limit === r.limit));

function checkArrive(a: unknown, r: ArriveRegime | undefined, p: string): string[] {
  if (!a || typeof a !== "object") return [`${p}: not an object`];
  const x = a as ArriveDef;
  const e: string[] = [];
  if (!fin(x.t) || x.t < ARRIVE_TMIN || x.t > ARRIVE_TMAX) e.push(`${p}: t must be in [${ARRIVE_TMIN},${ARRIVE_TMAX}]`);
  if (x.until !== undefined && (!fin(x.until) || x.until < x.t + 1 || x.until > ARRIVE_TMAX)) e.push(`${p}: until must be in [t+1,${ARRIVE_TMAX}]`);
  if (x.time !== undefined && x.time !== "local" && x.time !== "global") e.push(`${p}: time must be local|global`);
  if (x.medium !== undefined && x.medium !== "strata" && x.medium !== "uniform") e.push(`${p}: medium must be strata|uniform`);
  if (x.limit !== undefined && x.limit !== null && (!fin(x.limit) || x.limit <= 0 || x.limit > LIMIT_MAX)) e.push(`${p}: limit must be null or in (0,${LIMIT_MAX}]`);
  if (x.front !== undefined) {
    const f = x.front as Partial<ArriveFront> | null;
    if (!f || typeof f !== "object" || !fin(f.x) || !fin(f.y) || f.x < 0 || f.x > ARRIVE_FRONT_BOX || f.y < 0 || f.y > ARRIVE_FRONT_BOX
      || !fin(f.speed) || f.speed < ARRIVE_FRONT_MIN || f.speed > ARRIVE_FRONT_MAX) e.push(`${p}: front needs an origin in [0,${ARRIVE_FRONT_BOX}] and a speed in [${ARRIVE_FRONT_MIN},${ARRIVE_FRONT_MAX}]`);
  }
  if (x.name !== undefined && (typeof x.name !== "string" || !NAME_RE.test(x.name))) e.push(`${p}: name must be 1-10 capitals, digits or -`);
  if (x.time === undefined && x.medium === undefined && x.limit === undefined) e.push(`${p}: nothing changes`);
  else if (r && e.length === 0 && changesNothing(x, r)) e.push(`${p}: nothing changes`);
  return e;
}

/** Human-readable problems; empty array = valid. `base` (when known) lets us insist that something really changes. */
export function validateArrive(a: unknown, base?: Laws): string[] {
  return checkArrive(a, base ? baseRegime(base) : undefined, "arrive");
}

/** A whole edit list: each edit valid and really changing the regime it strikes on, in time order, no overlaps, unique names. */
export function validateArrives(list: unknown, base?: Laws): string[] {
  if (!Array.isArray(list)) return ["arrive: not a list"];
  if (list.length > ARRIVE_MAX) return [`arrive: at most ${ARRIVE_MAX} changes`];
  // a front is a claim about ONE change: with several edits the regimes at a point could strike in a different order than at another
  if (list.length > 1 && list.some((a) => a && typeof a === "object" && (a as ArriveDef).front !== undefined)) return ["arrive: a front stands alone (one change)"];
  const errs: string[] = [], names = new Set<string>();
  let reg = base ? baseRegime(base) : undefined, end = -Infinity;
  list.forEach((a, i) => {
    const e = checkArrive(a, reg, i === 0 ? "arrive" : `arrive ${i + 1}`);
    errs.push(...e);
    if (e.length > 0) { reg = undefined; return; }
    const x = a as ArriveDef;
    if (x.t < end + ARRIVE_GAP) errs.push(`arrive ${i + 1}: must strike at least ${ARRIVE_GAP}s after the previous change ends`);
    if (x.name !== undefined) { if (names.has(x.name)) errs.push(`arrive ${i + 1}: duplicate name ${x.name}`); names.add(x.name); }
    end = x.until ?? x.t;
    if (reg) reg = x.until === undefined ? applyEdit(reg, x) : reg;
  });
  return errs;
}

/** The arrival-side laws before and after the change (limit undefined = none declared). */
export function arriveRegimes(base: Laws, a: ArriveDef | undefined): ArriveRegime[] {
  const before = baseRegime(base);
  if (!a) return [before];
  return [before, applyEdit(before, a)];
}

/** One stretch of root time under one regime. `edit` = the edit that owns it (-1 = before the first edit); kind says how. */
export interface ArriveSpan { from: number; to: number; regime: ArriveRegime; edit: number; kind: "pre" | "in" | "undone" }

/** The timeline of regimes the edits make (edits must be valid: in order, undone before the next strikes). Right-continuous: a change owns its own instant. */
export function arriveSpans(base: Laws, edits: readonly ArriveDef[]): ArriveSpan[] {
  const spans: ArriveSpan[] = [{ from: 0, to: Infinity, regime: baseRegime(base), edit: -1, kind: "pre" }];
  let cur = spans[0].regime;
  edits.forEach((a, i) => {
    const prev = cur;
    spans[spans.length - 1].to = a.t;
    cur = applyEdit(prev, a);
    spans.push({ from: a.t, to: Infinity, regime: cur, edit: i, kind: "in" });
    if (a.until !== undefined) {
      spans[spans.length - 1].to = a.until;
      cur = prev;
      spans.push({ from: a.until, to: Infinity, regime: prev, edit: i, kind: "undone" });
    }
  });
  return spans;
}

/** The regime in force at root time t. */
export function regimeAt(base: Laws, edits: readonly ArriveDef[], t: number): ArriveRegime {
  const spans = arriveSpans(base, edits);
  for (let k = spans.length - 1; k >= 0; k--) if (t >= spans[k].from) return spans[k].regime;
  return spans[0].regime;
}

/** The declared speed ceiling in force at root time t (undefined = none). Accepts one edit, a list, or none. */
export const limitAt = (base: Laws, a: ArriveDef | readonly ArriveDef[] | undefined, t: number): number | undefined => regimeAt(base, arriveList(a), t).limit;

/** Every root time at which some regime strikes or is undone, ascending. */
export const arriveBoundaries = (edits: readonly ArriveDef[]): number[] => edits.flatMap((a) => (a.until === undefined ? [a.t] : [a.t, a.until])).sort((x, y) => x - y);

/** How an edit is named in era tags and notes: its designation, or plain ARRIVE while it is the only, unnamed one. */
export const arriveLabel = (a: ArriveDef): string => a.name ?? "ARRIVE";

/**
 * Era of a signal pair that lived from root time l0 (the cause was launched) to l1 (the last of the two was heard):
 * across-X when edit X strikes or is undone inside that window (the first such boundary), otherwise pre-X (before the first
 * edit X), post-X (in the regime edit X made) or undone-X (after X was undone). Empty string = no edits.
 */
export function arriveEra(base: Laws, edits: readonly ArriveDef[], l0: number, l1: number): string {
  if (edits.length === 0) return "";
  const spans = arriveSpans(base, edits);
  for (const sp of spans) if (sp.kind !== "pre" && sp.from > l0 && sp.from <= l1) return `across-${arriveLabel(edits[sp.edit])}`;
  let at = spans[0];
  for (const sp of spans) if (l0 >= sp.from) at = sp;
  if (at.kind === "pre") return `pre-${arriveLabel(edits[0])}`;
  return `${at.kind === "in" ? "post" : "undone"}-${arriveLabel(edits[at.edit])}`;
}

export const ARRIVE_LIMIT_STEPS = [1.5, 2, 4];

/** Short tag for a change, e.g. "TIME→GLOBAL · LIMIT ×2". */
export function arriveTag(a: ArriveDef, root?: number): string {
  const p: string[] = [];
  if (a.time !== undefined) p.push(`TIME→${a.time.toUpperCase()}`);
  if (a.medium !== undefined) p.push(`MEDIUM→${a.medium.toUpperCase()}`);
  if (a.limit !== undefined) p.push(a.limit === null ? "LIMIT→OFF" : `LIMIT→×${a.limit}`);
  if (a.until !== undefined) p.push(`undone t${Math.round(a.until)}`);
  if (a.front && root !== undefined) p.push(`front ×${+(a.front.speed / root).toFixed(2)} from (${Math.round(a.front.x)},${Math.round(a.front.y)})`);
  return p.join(" · ");
}

/** The Court's one-line note about the edits (one unnamed edit keeps the v1.56 wording). */
export function arriveNote(edits: readonly ArriveDef[], root?: number): string {
  if (edits.length === 0) return "";
  if (edits.length === 1 && edits[0].name === undefined) return ` · ARRIVE t${Math.round(edits[0].t)} ${arriveTag(edits[0], root)}`;
  return ` · ARRIVE ${edits.map((e) => `${e.name ? `${e.name} ` : ""}t${Math.round(e.t)} ${arriveTag(e, root)}`).join(" · ")}`;
}
