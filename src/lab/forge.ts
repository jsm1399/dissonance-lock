import { TMAX, auditEmitter, bentSettled, causalOrder, feedbackAudit, hasFeedback, metrics, newLab, settleBent, triangulate, zetaFix } from "./lab.js";
import type { Lab } from "./lab.js";
import { tellAt, tellLine } from "./fork.js";
import { arrivesOf, lawsOf, packJson, parseWorld, roundWorld, unpackJson } from "./world.js";
import type { EpochDef, WorldSpec } from "./world.js";
import { arriveTag, balancingDims, frontReach, frontShift, limitAtPoint, spreadExponent } from "../core/laws/index.js";
import type { ArriveDef } from "../core/laws/index.js";
import { CAUSE_PAIRS, LANE_MIN, NEAREST_TOL, ORDER_HEARD, courtCheck } from "./trials.js";
import type { Trial, TrialState } from "./trials.js";

/**
 * Trial Forge: turn ANY Observatory world into a shareable Calibration Trial.
 * The goal is never a number the author types in; it is a verdict of an instrument the Observatory already
 * trusts (loop stability audit, energy account, zeta clock fix). A trial can therefore only be passed by
 * making the world actually satisfy that audit, and it can only be published if its author has shown a world
 * that passes while the start state fails (a solvability witness checked at seal time).
 */
export type GoalKind = "damped" | "marginal" | "passive" | "conserved" | "baseline" | "flat" | "ordered" | "causal" | "court" | "unseen";
export const GOAL_KINDS: GoalKind[] = ["damped", "marginal", "passive", "conserved", "baseline", "flat", "ordered", "causal", "court", "unseen"];

/** Goals about WHERE the probe stands: the sky is locked, only the probe may move, and the start probe travels in the link. */
export const isProbeGoal = (g: Goal): boolean => g.kind === "flat" || g.kind === "ordered" || g.kind === "causal";
/** "ordered": the probe must hear at least this many pulses, with no inversions among them (a silent probe is not in order). */
export const ORDER_MIN_HEARD = ORDER_HEARD;

/** v1.64: a law an author may leave FREE in a probe trial. The law is then the knob: the probe is pinned and the sky is judged without it. */
export type FreeLaw = "path";
export const FREE_LAWS: FreeLaw[] = ["path"];
/** probe goals a free law can serve: the ones the route of a signal changes */
export const canFree = (g: Goal): boolean => g.kind === "ordered" || g.kind === "causal";

export interface Goal { kind: GoalKind; /** emitter the audit reads (conserved, baseline) */ target?: string }

/**
 * Structure the solver must not simply delete: derived from the start world, never typed by the author.
 * `sky` (probe goals only) is the whole start world: the player may move the probe, not rewrite the universe.
 */
export interface Keep { taps: number; dim: number; /** unseen goal: the start world, which the probe must not be able to tell from the edited one */ before?: WorldSpec; sky?: string; /** probe goals: one law the player may change (the sky is compared without it) and the probe is then pinned where the author left it */ free?: FreeLaw; pin?: ProbePos; /** court goal: the start world's measured laws stay */ laws?: LawKeep; /** court goal: the start world's law change (epoch) stays */ epoch?: EpochKeep; /** court goal: the start world's arrival-side change (ARRIVE) stays, with the lanes it makes too fast */ arrive?: ArriveKeep }

/**
 * A law change the start world carries is a MEASUREMENT, not a knob: its time, both dimensions and (for a front) its
 * origin stay, and a front may not be slowed below the slower of its start speed and the root speed (a front that
 * can be crawled to 0.1 passes any ceiling vacuously). What stays free is what the Court can judge: the JOIN, the
 * new regime's Gauss law, absorption and noise, and a front's speed above that floor. Derived from the start
 * world, never typed by the author, so links are unchanged.
 */
export interface EpochKeep {
  t: number; dimBefore: number; dimAfter: number; front?: { x: number; y: number; minSpeed: number };
  /**
   * The new regime's own measurements stay too (v1.53), by the same rules as the first regime's `LawKeep`: a measured flux
   * exponent (its dimension is locked, so it cannot be repaired by moving the dimension) and measured absorption / noise
   * when their length exponent is non-linear (the repair is the exponent, never a lower loss; the well stays).
   */
  post?: PostKeep;
  /** v1.55: further law changes of a several-regime world stay too, one entry per change in order: its time, the dimension it brings in and its own measured laws */
  later?: { t: number; dimAfter: number; post?: PostKeep }[];
}
export interface PostKeep { spread?: number; loss?: number; noise?: number; wells?: number }

function postKeepOf(spec: WorldSpec, ep: EpochDef | undefined = spec.epoch): PostKeep | undefined {
  const p = ep?.post;
  if (!p) return undefined;
  const k: PostKeep = {};
  if (p.spread !== undefined) k.spread = p.spread;
  if (p.loss > 0 && p.lossPow !== undefined && p.lossPow !== 1) k.loss = p.loss;
  if (p.noise > 0 && p.noisePow !== undefined && p.noisePow !== 1) { k.noise = p.noise; k.wells = spec.domains.filter((d) => d.shearMin !== null).length; }
  return Object.keys(k).length > 0 ? k : undefined;
}

/** An arrival-side change (ARRIVE) is a measurement too: its time and every knob stay; a lane it pushes over the limit may be repaired, not deleted. */
export interface ArriveKeep { def: ArriveDef; /** a front: its origin stays and it may not be slowed below this speed (root length per root time) */ frontMin?: number; /** the changes after the first, in time order */ later?: ArriveDef[]; lanes?: string[] }

function arriveKeepOf(spec: WorldSpec): ArriveKeep | undefined {
  const a = spec.arrive;
  if (!a) return undefined;
  const list = arrivesOf(spec);
  const lab0 = newLab(spec), base = lawsOf(spec), ts: number[] = [];
  for (let t = 0; t <= 240; t += 20) ts.push(t);
  for (const a of list) for (const b of a.until === undefined ? [a.t] : [a.t, a.until]) for (const sh of a.front ? [0, frontReach(a), ...lab0.tree.domains().map((d) => frontShift(a, d.centerRoot))] : [0]) ts.push(b + sh - 0.01, b + sh);
  const lanes = lab0.tree.domains().filter((d) => ts.some((t) => { const lim = limitAtPoint(base, list, d.centerRoot, t); return lim !== undefined && lab0.tree.laneSpeed(d, t) > lim * spec.rootSpeed * (1 + 1e-9); })).map((d) => d.id);
  const rnd = (x: ArriveDef): ArriveDef => ({ ...x, t: Math.round(x.t * 10) / 10 });
  return { def: rnd(a), ...(a.front ? { frontMin: Math.min(a.front.speed, spec.rootSpeed) } : {}), ...(list.length > 1 ? { later: list.slice(1).map(rnd) } : {}), ...(lanes.length > 0 ? { lanes } : {}) };
}

/** Which part of the measured arrival-side change did the player give up? Null = all kept. */
export function arriveKeepBroken(lab: Lab, k: ArriveKeep | undefined): string | null {
  if (!k) return null;
  const have = arrivesOf(lab.spec), want = [k.def, ...(k.later ?? [])];
  for (let i = 0; i < want.length; i++) {
    const w = want[i], a = have[i];
    if (!a) return `the arrival-side change at t ${w.t} (${arriveTag(w)}) was measured: keep it, repair the lanes and laws instead`;
    if (Math.abs(a.t - w.t) > 0.05) return `the arrival change happens at t ${w.t}: that time is measured`;
    if (a.until !== w.until || a.time !== w.time || a.medium !== w.medium || a.limit !== w.limit) return `the measured change ${arriveTag(w)} stays`;
    if (w.front) {
      if (!a.front) return "the arrival front was measured: keep it, only its speed may change";
      if (Math.abs(a.front.x - w.front.x) > 0.05 || Math.abs(a.front.y - w.front.y) > 0.05) return `the front's origin (${w.front.x}, ${w.front.y}) was measured: keep it`;
      if (k.frontMin !== undefined && a.front.speed < k.frontMin * (1 - 1e-9)) return `a front slower than ×${+(k.frontMin / lab.spec.rootSpeed).toFixed(2)} of root is no repair: it must still spread`;
    } else if (a.front) return "the change was simultaneous: a front is not a repair";
  }
  if (have.length > want.length) return "the measured arrival-side changes are all there is: do not add another";
  for (const id of k.lanes ?? []) {
    const d = lab.tree.domains().find((x) => x.id === id);
    if (!d) return `keep lane ${id}: it is part of the measurement`;
    let v = 0;
    for (let t = 0; t <= 240; t += 20) v = Math.max(v, lab.tree.laneSpeed(d, t));
    if (v < LANE_MIN * lab.spec.rootSpeed) return `keep lane ${id}: speed ×${LANE_MIN} or more`;
  }
  return null;
}

function epochKeepOf(spec: WorldSpec): EpochKeep | undefined {
  const ep = spec.epoch;
  if (!ep) return undefined;
  const post = postKeepOf(spec);
  return {
    t: Math.round(ep.t * 10) / 10, dimBefore: lawsOf(spec).dim, dimAfter: ep.post.dim,
    ...(post ? { post } : {}),
    ...(spec.later && spec.later.length > 0 ? { later: spec.later.map((q) => ({ t: Math.round(q.t * 10) / 10, dimAfter: q.post.dim, ...(postKeepOf(spec, q) ? { post: postKeepOf(spec, q) as PostKeep } : {}) })) } : {}),
    ...(ep.front ? { front: { x: ep.front.x, y: ep.front.y, minSpeed: Math.min(ep.front.speed, spec.rootSpeed) } } : {}),
  };
}

/** Which measured part of the law change did the player give up? Null = all kept. */
export function epochKeepBroken(lab: Lab, k: EpochKeep | undefined): string | null {
  if (!k) return null;
  const ep = lab.spec.epoch;
  if (!ep) return `the law change at t ${k.t} was measured: keep it, repair its join and laws instead`;
  if (Math.abs(ep.t - k.t) > 0.05) return `the change happens at t ${k.t}: that time is measured`;
  if (lawsOf(lab.spec).dim !== k.dimBefore || ep.post.dim !== k.dimAfter) return `D${k.dimBefore}→D${k.dimAfter} was measured: the dimensions stay`;
  if (k.front) {
    if (!ep.front) return "the front was measured: keep it, only its speed may change";
    if (Math.abs(ep.front.x - k.front.x) > 0.05 || Math.abs(ep.front.y - k.front.y) > 0.05) return `the front's origin (${k.front.x}, ${k.front.y}) was measured: keep it`;
    if (ep.front.speed < k.front.minSpeed * (1 - 1e-9)) return `a front slower than ×${+(k.front.minSpeed / lab.spec.rootSpeed).toFixed(2)} of root is no repair: it must still spread`;
  } else if (ep.front) return "the change was simultaneous: a front is not a repair";
  const wellCount = lab.spec.domains.filter((d) => d.shearMin !== null).length;
  const postBroken = (post: EpochDef["post"], pk: PostKeep | undefined, who: string): string | null => {
    if (!pk) return null;
    if (pk.spread !== undefined && post.spread !== pk.spread) return `${who} measured flux law stays: THEN·SPREAD must be r^-${pk.spread}`;
    if (pk.loss !== undefined && post.loss < pk.loss) return `${who} LOSS is measured at ${pk.loss}: keep it, fix its ABSORB law instead`;
    if (pk.noise !== undefined) {
      if (post.noise < pk.noise) return `${who} NOISE is measured at ${pk.noise}: keep it, fix its FADE law instead`;
      if (wellCount < (pk.wells ?? 0)) return `keep the well: ${who} noise lives in it`;
    }
    return null;
  };
  const first = postBroken(ep.post, k.post, "the new regime's");
  if (first) return first;
  const laters = k.later ?? [];
  const have = lab.spec.later ?? [];
  if (have.length !== laters.length) return `${1 + laters.length} law changes were measured: keep all of them, repair their joins and laws instead`;
  for (let i = 0; i < laters.length; i++) {
    const w = laters[i], q = have[i], name = `change ${i + 2}`;
    if (Math.abs(q.t - w.t) > 0.05) return `${name} happens at t ${w.t}: that time is measured`;
    if (q.post.dim !== w.dimAfter) return `${name} brings in D${w.dimAfter}: that dimension is measured`;
    const m = postBroken(q.post, w.post, `the regime after ${name}'s`);
    if (m) return m;
  }
  return null;
}

/**
 * Measurements a court trial may not repair away, derived from the start world (never typed by the author):
 * a flux exponent stays, measured absorption/noise stay (the well too), a speed limit stays with local clocks and the
 * lanes that broke it (they must remain lanes, not be deleted or flattened).
 */
export interface LawKeep { spread?: number; /** how far the effective flux exponent may move: 0 = SPREAD itself is locked, else the measured exponent is only approximate (no whole dimension balances it) */ spreadTol?: number; loss?: number; noise?: number; wells?: number; limit?: number; local?: boolean; lanes?: string[] }

function lawKeepOf(spec: WorldSpec): LawKeep | undefined {
  const L = lawsOf(spec), k: LawKeep = {};
  if (L.spread !== undefined) { k.spread = L.spread; k.spreadTol = balancingDims(L.spread).length > 0 ? 0 : NEAREST_TOL; }
  if (L.loss > 0 && L.lossPow !== undefined && L.lossPow !== 1) k.loss = L.loss;
  if (L.noise > 0 && L.noisePow !== undefined && L.noisePow !== 1) { k.noise = L.noise; k.wells = spec.domains.filter((d) => d.shearMin !== null).length; }
  if (L.limit !== undefined) {
    const lim = L.limit;
    k.limit = lim; k.local = L.time === "local";
    const t = newLab(spec).tree;
    const lanes = t.domains().filter((d) => laneSpeed(t, d.id) > lim * spec.rootSpeed * (1 + 1e-9)).map((d) => d.id);
    if (lanes.length > 0) k.lanes = lanes;
  }
  return Object.keys(k).length > 0 ? k : undefined;
}

/** Fastest root-frame speed a domain ever carries on the 20 s grid of the timeline. */
function laneSpeed(tree: Lab["tree"], id: string): number {
  const d = tree.domains().find((x) => x.id === id);
  if (!d) return 0;
  let v = 0;
  for (let t = 0; t <= 240; t += 20) v = Math.max(v, tree.laneSpeed(d, t));
  return v;
}

/** Which kept measurement did the player give up? Null = all kept. */
export function lawKeepBroken(lab: Lab, k: LawKeep | undefined): string | null {
  if (!k) return null;
  const L = lawsOf(lab.spec);
  if (k.spread !== undefined && (k.spreadTol ?? 0) === 0 && L.spread !== k.spread) return `the measured flux law was changed: SPREAD must stay r^-${k.spread}`;
  if (k.spread !== undefined && (k.spreadTol ?? 0) > 0 && Math.abs(spreadExponent(L) - k.spread) > (k.spreadTol as number) + 1e-9) return `flux r^-${spreadExponent(L)} is too far from the measurement r^-${k.spread} (allowed ±${k.spreadTol})`;
  if (k.loss !== undefined && L.loss < k.loss) return `LOSS is measured at ${k.loss}: keep it, fix the law instead`;
  if (k.noise !== undefined) {
    if (L.noise < k.noise) return `NOISE is measured at ${k.noise}: keep it, fix the law instead`;
    if (lab.spec.domains.filter((d) => d.shearMin !== null).length < (k.wells ?? 0)) return "keep the well: the noise lives in it";
  }
  if (k.limit !== undefined) {
    if (L.limit !== k.limit) return `the speed limit is the law: ×${k.limit} stays`;
    if (k.local && L.time !== "local") return "keep the lanes' own clocks: TIME must stay LOCAL";
    for (const id of k.lanes ?? []) if (laneSpeed(lab.tree, id) < LANE_MIN * lab.spec.rootSpeed) return `keep lane ${id}: speed ×${LANE_MIN} or more`;
  }
  return null;
}

/** Where the probe sits (root plane coordinates, plus hidden coordinates in bulk worlds). */
export interface ProbePos { x: number; y: number; z?: number; w?: number }
export const DEFAULT_PROBE: ProbePos = { x: 50, y: 50 };
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
/** The lab's probe as a link-safe position (rounded; hidden coordinates only when non-zero). */
export const probeOf = (l: Lab): ProbePos => ({
  x: r3(l.probe[0]), y: r3(l.probe[1]),
  ...(l.spec.bulk && l.probeZ !== 0 ? { z: r3(l.probeZ) } : {}), ...(l.spec.bulk2 && l.probeW !== 0 ? { w: r3(l.probeW) } : {}),
});
const isDefaultProbe = (p: ProbePos): boolean => p.x === DEFAULT_PROBE.x && p.y === DEFAULT_PROBE.y && !p.z && !p.w;
function putProbe(l: Lab, p: ProbePos): void {
  l.probe = [p.x, p.y]; l.probeZ = l.spec.bulk ? p.z ?? 0 : 0; l.probeW = l.spec.bulk2 ? p.w ?? 0 : 0;
  l.arrivals.clear(); l.rays.clear(); l.bent.clear(); l.tri = null;
}
/** Applies a trial's starting probe position to a fresh lab. */
export const placeProbe = putProbe;

export interface CustomTrial {
  v: 1; name: string; goal: Goal; /** scrub time the trial is set at */ t: number; world: WorldSpec;
  /** where the probe starts (probe goals; absent = the default probe) */
  probe?: ProbePos;
  /**
   * Probe goals: where the author's solution stood. A link carrying it is re-checked on arrival (the trial must be
   * solvable); the player is never shown it. Links made before v1.24 carry none and are still accepted.
   */
  witness?: ProbePos;
  /** v1.64: a law left free (probe goals ordered/causal). The probe is pinned at `probe`; the solution is the law at its other setting. */
  free?: FreeLaw;
}

export const MIN_TAP_GAIN = 0.25;
export const DAMPED_RATE = -0.01;
const NAME_MAX = 28;

const GOAL_TITLE: Record<GoalKind, string> = {
  damped: "Damp the loop", marginal: "Ring forever", passive: "Make it passive", conserved: "Conserve energy", baseline: "Quiet the clock", flat: "Clear the sightline", ordered: "Restore the order", causal: "Cause before effect", court: "Pass the court", unseen: "Change it unseen",
};
export const goalTitle = (k: GoalKind): string => GOAL_TITLE[k];

/** The sky as a probe trial compares it: the whole world, except the one law the author left free. */
export function skyOf(spec: WorldSpec, free?: FreeLaw): string {
  if (free !== "path" || !spec.laws) return packJson(roundWorld(spec));
  return packJson(roundWorld({ ...spec, laws: { ...spec.laws, path: "straight" } }));
}
/** The same world with the free law at its other setting (the author's repair, and the check that a link can be solved). */
export const flipPath = (spec: WorldSpec): WorldSpec => ({ ...spec, laws: { ...lawsOf(spec), path: lawsOf(spec).path === "bent" ? "straight" : "bent" } });
const samePos = (a: ProbePos, b: ProbePos): boolean => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs((a.z ?? 0) - (b.z ?? 0)) < 0.01 && Math.abs((a.w ?? 0) - (b.w ?? 0)) < 0.01;
/** Why a probe goal's sky is not intact (null = intact). */
function skyBroken(lab: Lab, keep: Keep): string | null {
  if (keep.sky === undefined) return null;
  if (skyOf(lab.spec, keep.free) !== keep.sky) return keep.free ? "the sky was changed: only the PATH law may move" : "the sky was changed: only the probe may move";
  if (keep.pin && !samePos(probeOf(lab), keep.pin)) return "the probe is pinned here: the law is the knob";
  return null;
}

export const keepOf = (spec: WorldSpec, goal?: Goal, free?: FreeLaw, pin?: ProbePos): Keep => ({
  taps: spec.emitters.filter((e) => e.fb).length, dim: lawsOf(spec).dim,
  ...(goal && isProbeGoal(goal) ? { sky: skyOf(spec, free), ...(free ? { free, ...(pin ? { pin } : {}) } : {}) } : {}),
  ...(goal?.kind === "unseen" ? { before: spec } : {}),
  ...(goal?.kind === "court" ? (() => { const laws = lawKeepOf(spec), epoch = epochKeepOf(spec), arrive = arriveKeepOf(spec); return { ...(laws ? { laws } : {}), ...(epoch ? { epoch } : {}), ...(arrive ? { arrive } : {}) }; })() : {}),
});

/** Why a goal cannot be set on this world (empty = it can). */
export function goalProblems(spec: WorldSpec, g: Goal): string[] {
  const taps = spec.emitters.filter((e) => e.fb).length;
  const target = g.target === undefined ? undefined : spec.emitters.find((e) => e.id === g.target);
  switch (g.kind) {
    case "damped": case "marginal": return taps > 0 ? [] : ["needs a feedback loop (LOOP tool)"];
    case "passive": return taps > 0 ? [] : ["needs at least one feedback tap (LOOP tool)"];
    case "conserved": return target ? [] : ["select the emitter whose energy is audited"];
    case "baseline":
      if (arrivesOf(spec).some((a) => a.medium !== undefined || a.time !== undefined)) return ["the zeta baseline assumes one signal speed: refused while ARRIVE changes the medium or clocks"];
      return target && target.zeta !== undefined ? [] : ["select a zeta beacon (ZETA)"];
    case "flat":
      if (arrivesOf(spec).some((a) => a.medium !== undefined || a.time !== undefined)) return ["TRI assumes the nominal signal speed: refused while ARRIVE changes the medium or clocks"];
      return target ? [] : ["select the emitter the array locates"];
    case "ordered":
      if (spec.emitters.length < 3) return ["needs at least three emitters to put in order"];
      return [];
    case "causal":
      if (!spec.emitters.some((e) => e.relay)) return ["needs a relay (RELAY tool): a cause and its effect"];
      return [];
    case "court": return [];
    case "unseen": {
      if (!spec.domains.some((d) => d.id === g.target)) return ["select the patch whose clock must change (a domain)"];
      const restless = spec.epoch || spec.arrive || spec.bulk || lawsOf(spec).path === "bent" || spec.domains.some((d) => d.changes.length > 0) || spec.emitters.some((e) => e.vx || e.vy || e.fb || e.relay || e.period > UNSEEN_PERIOD);
      return restless ? [`UNSEEN needs a still world: no timed changes, motion, loops, relays, bulk or bent paths; periods ≤ ${UNSEEN_PERIOD}`] : [];
    }
    default: return ["unknown goal"];
  }
}

const rate = (r: number): string => `${r >= 0 ? "+" : ""}${r.toFixed(3)}/s`;

/** v1.72 UNSEEN: how much the patch's clock must change (either way), the longest source period, and how far the records are compared. */
export const UNSEEN_FACTOR = 2;
const UNSEEN_PERIOD = 10, UNSEEN_HORIZON = 60;
let lastUnseen: { key: string; res: TrialState } | null = null;

/**
 * Has the patch really changed while the listener's record has not? The listener is pinned at the default probe, so
 * walking the probe away proves nothing. A still world repeats, so agreement through the horizon is agreement for good.
 */
function unseen(lab: Lab, id: string, before: WorldSpec): TrialState {
  const key = JSON.stringify([lab.spec, before]);
  if (lastUnseen?.key === key) return lastUnseen.res;
  const rest = (w: WorldSpec): string => packJson(roundWorld({ ...w, domains: w.domains.map((d) => (d.id === id ? { ...d, origin: [0, 0], rate: 1 } : d)) }));
  const was = before.domains.find((d) => d.id === id), now = lab.spec.domains.find((d) => d.id === id);
  const judged = (): TrialState => {
    if (!was || !now || rest(lab.spec) !== rest(before)) return { ok: false, status: `only the place and clock rate of ${id} may change` };
    const f = now.rate / was.rate;
    if (f < UNSEEN_FACTOR && f > 1 / UNSEEN_FACTOR) return { ok: false, status: `${id} clock ×${f.toFixed(2)} of before · need ×${UNSEEN_FACTOR} or more (or ×${1 / UNSEEN_FACTOR} or less)` };
    const tell = tellAt(newLab(before), lab, [DEFAULT_PROBE.x, DEFAULT_PROBE.y], UNSEEN_HORIZON);
    return tell ? { ok: false, status: tellLine(tell, TMAX) } : { ok: true, status: `✓ ${id} clock ×${f.toFixed(2)} and the centre never knows` };
  };
  const res = judged();
  lastUnseen = { key, res };
  return res;
}

/** Judge a lab against a goal. Pure: reads only the Observatory's own audits. */
export function checkGoal(lab: Lab, goal: Goal, keep: Keep): TrialState {
  const taps = lab.spec.emitters.filter((e) => e.fb);
  switch (goal.kind) {
    case "damped": case "marginal": {
      if (!hasFeedback(lab) || taps.length < keep.taps) return { ok: false, status: "a tap was removed: keep the loop, tame it" };
      const w = feedbackAudit(lab).worst;
      if (!w) return { ok: false, status: "no loop left: keep it" };
      const ok = goal.kind === "damped" ? w.verdict === "damped" && w.rate <= DAMPED_RATE : w.verdict === "marginal";
      const need = goal.kind === "damped" ? "need damped, faster than -0.010/s" : "need marginal, within ±0.002/s";
      return { ok, status: `${w.verdict.toUpperCase()} ${rate(w.rate)} · ${need}` };
    }
    case "passive": {
      if (taps.length < keep.taps) return { ok: false, status: "a tap was removed: keep them all" };
      const weak = taps.some((e) => (e.fb?.gain ?? 0) < MIN_TAP_GAIN);
      const a = feedbackAudit(lab);
      const sum = taps.reduce((s, e) => s + (e.fb?.gain ?? 0), 0);
      return { ok: !a.amplifier && !weak, status: `${a.amplifier ? "✗ energy created" : "✓ passive"} · fan-out ${sum.toFixed(2)} · need passive, each tap ≥ ${MIN_TAP_GAIN.toFixed(2)}` };
    }
    case "conserved": {
      const au = goal.target ? auditEmitter(lab, goal.target) : null;
      if (!au) return { ok: false, status: "no pulse heard from the audited emitter yet" };
      const L = lawsOf(lab.spec);
      const v = au.audit.verdict;
      return { ok: v === "conserved" && L.dim === keep.dim, status: `energy ${v.toUpperCase()} · DIM ${L.dim} · need conserved at DIM ${keep.dim}` };
    }
    case "baseline": {
      const f = goal.target ? zetaFix(lab, goal.target) : null;
      if (!f || !f.fix) return { ok: false, status: "probe is still listening…" };
      return { ok: f.verdict === "baseline" && f.identified, status: `${f.verdict.toUpperCase()} · deviation ${(f.deviation * 100).toFixed(2)}% · need baseline (< 0.30%)` };
    }
    case "flat": {
      { const sb = skyBroken(lab, keep); if (sb) return { ok: false, status: sb }; }
      const tr = goal.target ? triangulate(lab, goal.target) : null;
      if (!tr) return { ok: false, status: "array listening…" };
      return { ok: tr.verdict === "flat", status: `${tr.verdict.toUpperCase()} · misfit ${tr.fix.residual.toFixed(4)}s · need flat (≤ 0.0001s)` };
    }
    case "ordered": {
      { const sb = skyBroken(lab, keep); if (sb) return { ok: false, status: sb }; }
      if (!bentSettled(lab)) return { ok: false, status: "solving bent paths…" };
      const m = metrics(lab);
      return { ok: m.heard >= ORDER_MIN_HEARD && m.inversions === 0, status: `${m.inversions} inversion${m.inversions === 1 ? "" : "s"} · heard ${m.heard} · need 0 inversions among ≥ ${ORDER_MIN_HEARD} pulses` };
    }
    case "causal": {
      { const sb = skyBroken(lab, keep); if (sb) return { ok: false, status: sb }; }
      if (!bentSettled(lab)) return { ok: false, status: "solving bent paths…" };
      const c = causalOrder(lab);
      return { ok: c.pairs >= CAUSE_PAIRS && c.reversed === 0, status: `${c.reversed} of ${c.pairs} effects heard before their cause${c.reversed ? ` · worst lead ${c.worst.toFixed(1)}s` : ""} · need 0 among ≥ ${CAUSE_PAIRS}` };
    }
    case "court": {
      const broken = lawKeepBroken(lab, keep.laws) ?? epochKeepBroken(lab, keep.epoch) ?? arriveKeepBroken(lab, keep.arrive);
      return broken !== null ? { ok: false, status: broken } : courtCheck(lab, keep.taps);
    }
    case "unseen": return goal.target && keep.before ? unseen(lab, goal.target, keep.before) : { ok: false, status: "no patch chosen" };
    default: return { ok: false, status: "unknown goal" };
  }
}

/** Strict probe parse: undefined = absent, null = malformed. Hidden coordinates need the matching hidden axis. */
function parseProbe(raw: unknown, world: WorldSpec): ProbePos | undefined | null {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const q = raw as Record<string, unknown>;
  const fin = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  if (!fin(q.x, 0, 100) || !fin(q.y, 0, 100)) return null;
  const p: ProbePos = { x: r3(q.x), y: r3(q.y) };
  if (q.z !== undefined) { if (!world.bulk || !fin(q.z, -40, 40)) return null; p.z = r3(q.z); }
  if (q.w !== undefined) { if (!world.bulk2 || !fin(q.w, -40, 40)) return null; p.w = r3(q.w); }
  return Object.keys(q).every((k) => k === "x" || k === "y" || k === "z" || k === "w") ? p : null;
}

const clean = (s: string): string => s.replace(/[^A-Za-z0-9 ·\-]/g, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

export function briefOf(goal: Goal, keep: Keep): string {
  if (keep.free === "path" && goal.kind === "causal") return "Probe pinned. Some relayed effects are heard before their cause. The sky is fixed; one law is free: PATH (P). Set it so every cause comes first.";
  if (keep.free === "path" && goal.kind === "ordered") return "Probe pinned. These pulses are heard out of order. The sky is fixed; one law is free: PATH (P). Set it so every pulse arrives in order.";
  const taps = keep.taps === 1 ? "the tap" : `all ${keep.taps} taps`;
  switch (goal.kind) {
    case "damped": return `Make this loop die out, faster than -0.010/s. Keep ${taps}; do not delete the loop.`;
    case "marginal": return `Tune this loop so it rings forever: neither fading nor growing. Keep ${taps}.`;
    case "passive": return `Together the taps send out more energy than they hear. Make the world passive; keep ${taps}, each at gain 0.25 or more.`;
    case "conserved": return `The audit of ${goal.target} does not conserve energy. Make it read conserved and keep DIM at ${keep.dim}.`;
    case "baseline": return `${goal.target} is a zeta beacon whose timing is not arithmetic. Make the probe's FIX read baseline.`;
    case "flat": return `The sky bends the echoes of ${goal.target}, so the probe array misreads it. Move the probe until TRI reads FLAT. Leave the sky alone.`;
    case "causal": return `The probe hears some relayed effects before the pulse that caused them. Move it to where every cause arrives first: 0 reversals among at least ${CAUSE_PAIRS} cause-effect pairs. Leave the sky alone.`;
    case "ordered": return `The probe hears these emitters out of order. Move it until every pulse arrives in the order it was sent: 0 inversions among at least ${ORDER_MIN_HEARD} pulses. Leave the sky alone.`;
    case "court": return `The court finds a principle broken in this world. Bring its verdict to no principle broken (COURT, key A).${keep.taps ? ` Keep ${taps}, each at gain 0.25 or more.` : ""}${keep.laws ? " The measured laws are data and stay: repair the laws that break the principles." : ""}${keep.arrive ? ` The measured arrival-side change at t ${keep.arrive.def.t} (${arriveTag(keep.arrive.def)}) stays${keep.arrive.def.front ? ` (its front starts at (${keep.arrive.def.front.x}, ${keep.arrive.def.front.y}): that origin stays and the front must still spread)` : ""}${keep.arrive.later && keep.arrive.later.length > 0 ? `, and so ${keep.arrive.later.length === 1 ? "does" : "do"} the ${keep.arrive.later.length} later one${keep.arrive.later.length === 1 ? "" : "s"} (${keep.arrive.later.map((q) => `t ${q.t} ${arriveTag(q)}`).join(", ")})` : ""}: repair the lanes and laws around it.` : ""}${keep.epoch ? ` The measured change D${keep.epoch.dimBefore}→D${keep.epoch.dimAfter} at t ${keep.epoch.t}${keep.epoch.front ? " and its origin" : ""} stays: repair its join and laws.${keep.epoch.post ? " What was measured of the new regime stays too." : ""}${keep.epoch.later && keep.epoch.later.length > 0 ? ` So do the ${keep.epoch.later.length} later change${keep.epoch.later.length === 1 ? "" : "s"} (${keep.epoch.later.map((q) => `t ${q.t} →D${q.dimAfter}`).join(", ")}).` : ""}` : ""}`;
    case "unseen": return `Change ${goal.target} without the listener at the centre ever knowing: run its clock ×${UNSEEN_FACTOR} or more (or half or less). Only its place and rate may change.`;
    default: return "";
  }
}

export type ForgeResult = { ok: true; trial: CustomTrial } | { ok: false; why: string };

/**
 * Seal a trial. `start` is the broken world as the author left it, `solved` the lab the author then repaired.
 * Refuses unless the goal is settable, the start FAILS it and the solved world PASSES it (the witness).
 */
export function forge(name: string, goal: Goal, t: number, start: WorldSpec, solved: WorldSpec, startProbe?: ProbePos, solvedProbe?: ProbePos, free?: FreeLaw): ForgeResult {
  // judge both worlds exactly as a player will meet them: rounded for the link, default probe, the trial's scrub time
  const world = parseWorld(roundWorld(start)), fixed = parseWorld(roundWorld(solved));
  if (!world || !fixed) return { ok: false, why: "that world is not shareable" };
  const problems = goalProblems(world, goal);
  if (problems.length > 0) return { ok: false, why: problems[0] };
  const tt = Math.min(TMAX, Math.max(0, Math.round(t * 10) / 10));
  if (free && !canFree(goal)) return { ok: false, why: "a free law needs a probe goal: ORDERED or CAUSAL" };
  const flat = isProbeGoal(goal);
  const sp = flat ? roundProbe(startProbe ?? DEFAULT_PROBE) : undefined;
  const keep = keepOf(world, goal, free, free ? sp : undefined);
  if (judge(world, goal, keep, tt, sp).ok) return { ok: false, why: "the start already passes: break it first" };
  const wp = flat ? roundProbe(solvedProbe ?? sp ?? DEFAULT_PROBE) : undefined;
  if (free && sp && wp && !samePos(sp, wp)) return { ok: false, why: "the probe is pinned: leave it where it was and change the law" };
  const w = judge(fixed, goal, keep, tt, wp);
  if (!w.ok) return { ok: false, why: `not solved yet · ${w.status}` };
  return { ok: true, trial: { v: 1, name: clean(name) || `Custom ${goalTitle(goal.kind)}`, goal: { ...goal }, t: tt, world, ...(sp && !isDefaultProbe(sp) ? { probe: sp } : {}), ...(wp && !free ? { witness: wp } : {}), ...(free ? { free } : {}) } };
}

const roundProbe = (p: ProbePos): ProbePos => ({ x: r3(p.x), y: r3(p.y), ...(p.z ? { z: r3(p.z) } : {}), ...(p.w ? { w: r3(p.w) } : {}) });

/**
 * Judge a bare world with a fresh lab, as every player of a shared trial sees it: the default probe, except for
 * flat goals, whose whole point is where the probe stands.
 */
export function judge(world: WorldSpec, goal: Goal, keep: Keep, t: number, probe?: ProbePos): TrialState {
  const l = newLab(world);
  l.t = t;
  if (isProbeGoal(goal) && probe) putProbe(l, probe);
  settleBent(l); // a bent world is judged on its solved paths, as the Observatory shows them
  return checkGoal(l, goal, keep);
}

/** Does this world already satisfy the goal at scrub time t (a trial must start broken)? */
export const startsSolved = (world: WorldSpec, goal: Goal, t: number, probe?: ProbePos, free?: FreeLaw): boolean => judge(world, goal, keepOf(world, goal, free, free ? probe ?? DEFAULT_PROBE : undefined), t, probe).ok;

/** The runnable Trial for a custom spec (same shape as the built-in ones). */
export function asTrial(ct: CustomTrial): Trial {
  const keep = keepOf(ct.world, ct.goal, ct.free, ct.free ? ct.probe ?? DEFAULT_PROBE : undefined);
  return {
    id: "custom", name: ct.name, brief: briefOf(ct.goal, keep), t: ct.t, probeOnly: isProbeGoal(ct.goal), ...(ct.probe ? { probe: ct.probe } : {}),
    world: () => parseWorld(JSON.parse(JSON.stringify(ct.world))) as WorldSpec,
    check: (lab) => checkGoal(lab, ct.goal, keep),
  };
}

export const encodeTrial = (ct: CustomTrial): string =>
  packJson({ v: 1, n: ct.name, g: ct.goal.kind, e: ct.goal.target, t: ct.t, w: roundWorld(ct.world), ...(ct.probe ? { p: ct.probe } : {}), ...(ct.witness ? { s: ct.witness } : {}), ...(ct.free ? { f: ct.free } : {}) });

/** Strict parse of an untrusted link. Null on any problem, including a trial that is already solved on arrival. */
export function decodeTrial(s: string): CustomTrial | null {
  try {
    const j = unpackJson(s) as { v?: unknown; n?: unknown; g?: unknown; e?: unknown; t?: unknown; w?: unknown; p?: unknown; s?: unknown; f?: unknown } | undefined;
    if (!j || typeof j !== "object" || j.v !== 1) return null;
    if (typeof j.g !== "string" || !GOAL_KINDS.includes(j.g as GoalKind)) return null;
    if (typeof j.t !== "number" || !Number.isFinite(j.t) || j.t < 0 || j.t > TMAX) return null;
    if (j.e !== undefined && typeof j.e !== "string") return null;
    const world = parseWorld(j.w);
    if (!world) return null;
    const goal: Goal = { kind: j.g as GoalKind, ...(j.e === undefined ? {} : { target: j.e }) };
    if (goalProblems(world, goal).length > 0) return null;
    const probe = parseProbe(j.p, world);
    if (probe === null || (probe !== undefined && !isProbeGoal(goal))) return null;
    const witness = parseProbe(j.s, world);
    if (witness === null || (witness !== undefined && !isProbeGoal(goal))) return null;
    if (j.f !== undefined && (j.f !== "path" || !canFree(goal))) return null;
    const free = j.f === "path" ? "path" as const : undefined;
    if (startsSolved(world, goal, j.t, probe, free)) return null;
    // a free law must be a real knob: the same sky with PATH at its other setting passes, the probe where the link pins it
    if (free && !judge(flipPath(world), goal, keepOf(world, goal, free, probe ?? DEFAULT_PROBE), j.t, probe ?? DEFAULT_PROBE).ok) return null;
    // a link that carries its solution must really be solvable: forged or damaged witnesses are refused
    if (witness && !judge(world, goal, keepOf(world, goal), j.t, witness).ok) return null;
    return { v: 1, name: clean(typeof j.n === "string" ? j.n : "") || `Custom ${goalTitle(goal.kind)}`, goal, t: j.t, world, ...(probe ? { probe } : {}), ...(witness ? { witness } : {}), ...(free ? { free } : {}) };
  } catch {
    return null;
  }
}
