/**
 * FORK: two realities, one observer. A world is pinned as reality A, the player goes on editing it (reality B), and the
 * instrument answers the causal question: WHEN can a probe standing somewhere first tell which of the two it is in?
 * The probe observes only what reaches it: which source, when, how strong (flux) and how clear (fidelity). Until that
 * record differs, no measurement it can make separates the realities.
 */
import { TMAX, arrivalAt, auditPulse, emissionsUpTo, feedbackOf, newLab, rebuild } from "./lab.js";
import type { Emission, Lab } from "./lab.js";
import type { Vec } from "../core/strata/index.js";
import type { WorldSpec } from "./world.js";

/** Resolution of the probe's clock (s) and of its strength / clarity meters (relative). */
export const FORK_DT = 0.01;
export const FORK_REL = 1e-3;
/** Horizons tried in turn: most differences show early, so most questions never march the whole timeline. */
export const FORK_STEPS = [30, 60, 120, TMAX];
/** Cells per side of the FORK map. */
export const FORK_N = 20;

export type Channel = "time" | "strength" | "clarity";
export interface Mark { t: number; flux: number; clarity: number }
export interface Tell {
  /** earliest time the two records differ */
  t: number;
  source: string;
  channel: Channel;
  /** what each reality delivered there (null = nothing from that source) */
  a: Mark | null;
  b: Mark | null;
}

const copy = (spec: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(spec)) as WorldSpec;

/** A frozen copy of the lab's world, to be pinned as the other reality. */
export const forkLab = (lab: Lab): Lab => newLab(copy(lab.spec));

export const sameReality = (a: Lab, b: Lab): boolean => JSON.stringify(a.spec) === JSON.stringify(b.spec);

/** Trade places: `lab` takes the pinned world, and the world it held is returned as the new pin. */
export function swapFork(lab: Lab, other: Lab): Lab {
  const pinned = forkLab(lab);
  lab.spec = copy(other.spec);
  lab.seq = Math.max(lab.seq, other.seq);
  lab.sel = null;
  rebuild(lab);
  return pinned;
}

/** The same observer, standing at p, inside `lab`'s world (its own arrival caches; launch times are shared). */
export function observer(lab: Lab, who: Lab, p: Vec): Lab {
  feedbackOf(lab);
  return { ...lab, probe: p, probeZ: who.probeZ, probeW: who.probeW, arrivals: new Map(), rays: new Map(), bent: new Map(), exact: true };
}

interface Heard { t: number; em: Emission }

/** Everything heard by `until`, per source, in arrival order. */
function record(at: Lab, until: number): Map<string, Heard[]> {
  const out = new Map<string, Heard[]>();
  for (const em of emissionsUpTo(at, until, 1e4)) {
    const t = arrivalAt(at, em);
    if (t > until) continue;
    const list = out.get(em.emitter);
    if (list) list.push({ t, em }); else out.set(em.emitter, [{ t, em }]);
  }
  for (const list of out.values()) list.sort((x, y) => x.t - y.t || x.em.launchRoot - y.em.launchRoot);
  return out;
}

function mark(at: Lab, h: Heard | undefined): Mark | null {
  const e = h && at.spec.emitters.find((x) => x.id === h.em.emitter);
  if (!h || !e) return null;
  const a = auditPulse(at, e, h.em);
  return { t: h.t, flux: a.intensity * (h.em.amp ?? 1), clarity: a.fidelity };
}

const apart = (x: number, y: number): boolean => Math.abs(x - y) > FORK_REL * Math.max(Math.abs(x), Math.abs(y));

/** The first difference within one source's two records, or null if they agree as far as `until`. */
function firstDiff(a: Lab, b: Lab, source: string, x: Heard[], y: Heard[], until: number): Tell | null {
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i], q = y[i];
    if (p && q) {
      const ma = mark(a, p), mb = mark(b, q);
      if (!ma || !mb) continue;
      const channel: Channel | null = Math.abs(p.t - q.t) > FORK_DT ? "time" : apart(ma.flux, mb.flux) ? "strength" : apart(ma.clarity, mb.clarity) ? "clarity" : null;
      if (channel) return { t: Math.min(p.t, q.t), source, channel, a: ma, b: mb };
    } else {
      const only = (p ?? q) as Heard;
      // right at the horizon the partner may simply not have arrived yet
      if (only.t <= until - FORK_DT) return { t: only.t, source, channel: "time", a: mark(a, p), b: mark(b, q) };
    }
  }
  return null;
}

/**
 * The earliest time an observer at p can tell reality `a` from reality `b`, searching as far as `horizon`.
 * null = their records are identical through the horizon. The observer is `b`'s probe (hidden coordinates included).
 */
export function tellAt(a: Lab, b: Lab, p: Vec = b.probe, horizon = TMAX): Tell | null {
  if (sameReality(a, b)) return null;
  const oa = observer(a, b, p), ob = observer(b, b, p);
  for (const step of [...FORK_STEPS.filter((s) => s < horizon), horizon]) {
    const ra = record(oa, step), rb = record(ob, step);
    let best: Tell | null = null;
    for (const source of new Set([...ra.keys(), ...rb.keys()])) {
      const d = firstDiff(oa, ob, source, ra.get(source) ?? [], rb.get(source) ?? [], step);
      if (d && (!best || d.t < best.t)) best = d;
    }
    // an arrival at or before the horizon is final, so the first horizon that shows a difference shows the earliest
    if (best) return best;
  }
  return null;
}

const n1 = (x: number): string => x.toFixed(1);
const n3 = (x: number): string => (x !== 0 && Math.abs(x) < 0.01 ? x.toExponential(1) : x.toPrecision(3));

/** The instrument line: what the probe knows at time `now`. `flip` = the lab being edited is reality A. */
export function tellLine(tell: Tell | null, now: number, flip = false): string {
  if (!tell) return `probe: no measurement separates A from B through t ${TMAX}`;
  if (tell.t > now) return `probe: no difference yet · first tell at t ${n1(tell.t)}`;
  const [a, b] = flip ? [tell.b, tell.a] : [tell.a, tell.b];
  const what = !a || !b ? `${tell.source} reaches it only in ${a ? "A" : "B"}`
    : tell.channel === "time" ? `${tell.source} arrives  A ${n1(a.t)} / B ${n1(b.t)}`
    : tell.channel === "strength" ? `${tell.source} strength  A ${n3(a.flux)} / B ${n3(b.flux)}`
    : `${tell.source} clarity  A ${n3(a.clarity)} / B ${n3(b.clarity)}`;
  return `probe knows since t ${n1(tell.t)} · ${what}`;
}
