import { bentRoute, coveredAt, pointAlong, reach, FB_BASE, analyzeFeedback, arrivalField, countInversions, calibrateBeacon, fermatField, lagSpread, locateND, locateSource, march, runFeedback, sampleField, zeroCountUpTo, zetaZero } from "../core/strata/index.js";
import type { Arrival, ArrivalField, BentRoute, Site, BeaconFix, LocateFix, FbAudit, FbEdge, FbNode, FbPulse, FbResult, FbSeed, StrataTree, Vec } from "../core/strata/index.js";
import { DIM_MAX, DIM_MIN, EPOCH_GAP, EPOCH_LATER_MAX, EPOCH_TMIN, LAWFUL, auditCuts, auditEpoch, auditRegimes, frontCuts, fluxPart, LOSS_STEPS, NOISE_STEPS, NOISEPOW_STEPS, SPREAD_STEPS, LOSSPOW_STEPS, LIMIT_STEPS, auditRay, consistentLaws, fitAbsorption, fitDelay, fitNoisePow } from "../core/laws/index.js";
import type { DelayFit, EpochAudit, EpochDef, LawGuess, Laws, SpreadFit } from "../core/laws/index.js";
import { DEPTH_CAP, LIMITS, MOVE_MAX, SLIDE_MAX, arrivesOf, buildTree, defaultWorld, epochsOf, hiddenAxes, lawsAfter, lawsOf, regimesOf, wellIds, moveBox } from "./world.js";
import { frontShift, isLawful, ARRIVE_GAP, ARRIVE_LIMIT_STEPS, ARRIVE_MAX, ARRIVE_NAMES, ARRIVE_TMAX, ARRIVE_TMIN, applyEdit, baseRegime, regimeAt, validateArrives } from "../core/laws/index.js";
import type { ArriveDef, ArriveRegime } from "../core/laws/index.js";
import type { DomainDef, EmitterDef, WorldSpec } from "./world.js";

export const SIZE = 100;
export const TMAX = 240;
export const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
const MARCH = { maxStep: 1 };

export type Tool = "select" | "fast" | "well" | "micro" | "emit" | "relay" | "loop" | "erase";
export interface Sel { kind: "domain" | "emitter" | "probe"; id: string }

export interface Emission {
  emitter: string;
  hue: number;
  k: number;
  domain: string;
  /** emitter position in its own domain coords */
  pos: Vec;
  launchLocal: number;
  launchRoot: number;
  /** strength relative to an independent pulse (feedback echoes only) */
  amp?: number;
  /** "emitter|k" of the pulse that caused this echo (feedback echoes only) */
  cause?: string;
}

export interface Perceived { emission: Emission; arrival: number; lag: number }

export interface Lab {
  spec: WorldSpec;
  tree: StrataTree;
  t: number;
  playing: boolean;
  speedIdx: number;
  probe: Vec;
  /** probe height off the plane (bulk worlds only) */
  probeZ: number;
  /** probe position along the second hidden axis (bulk2 worlds only) */
  probeW: number;
  sel: Sel | null;
  tool: Tool;
  seq: number;
  heat: { emitter: string; k: number; launchLocal: number; field: ArrivalField } | null;
  /** bumps on every structural change (caches key off it) */
  rev: number;
  arrivals: Map<string, number>;
  /** full marches (with per-domain path segments) for the current probe */
  rays: Map<string, Arrival>;
  /** bent-path (Fermat) arrival fields per emission, valid for the current rev */
  fields: Map<string, ArrivalField>;
  /** bent arrival at the current probe, per emission */
  bent: Map<string, number>;
  /** bent fields still being solved (0 = all ready) */
  pending: number;
  /** launch times per pulse ("emitter|k"), null = never happens (cut or caused by a cut); valid for the current rev */
  launches: Map<string, Launch | null>;
  /** relay pulses whose launch was last answered on the chord because a bent cause field was still unsolved (never cached) */
  prov: Set<string>;
  /** bumps whenever a launch had to fall back to the chord (lets a caller tell exact from provisional) */
  provN: number;
  /** solve bent cause fields on demand (scratch labs: the Court): launches are always exact, never provisional */
  exact?: boolean;
  /** feedback cascade of the current rev (null = not computed yet) */
  fb: FbCache | null;
  /** stability audit of the feedback graph, keyed by rev and scrub time */
  fbAudit: { key: string; value: FbAudit } | null;
  /** law inference for one emitter, keyed by rev and emitter */
  lawFit: { key: string; value: LawFitResult | null } | null;
  /** the same inference under the regime AFTER the epoch (own slot: both are drawn every frame) */
  lawFitAfter: { key: string; value: LawFitResult | null } | null;
  /** array triangulation, keyed by rev, emitter, probe and scrub time */
  tri: { key: string; value: TriResult | null } | null;
}

export interface FbCache { result: FbResult; byNode: Map<string, FbEcho[]>; byKey: Map<string, FbEcho> }
export type FbEcho = FbPulse;

export interface Launch { launchLocal: number; launchRoot: number }

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const clampPt = (p: Vec): Vec => [clamp(p[0], 0, SIZE), clamp(p[1], 0, SIZE)];

export function newLab(spec: WorldSpec = defaultWorld()): Lab {
  let seq = 1;
  for (const id of [...spec.domains.map((d) => d.id), ...spec.emitters.map((e) => e.id)]) {
    const n = Number(id.replace(/\D/g, ""));
    if (Number.isFinite(n)) seq = Math.max(seq, n + 1);
  }
  return {
    spec, tree: buildTree(spec), t: 0, playing: false, speedIdx: 2, probe: [50, 50], probeZ: 0, probeW: 0, sel: null, tool: "select",
    seq, heat: null, rev: 0, arrivals: new Map(), rays: new Map(), fields: new Map(), bent: new Map(), pending: 0, launches: new Map(), prov: new Set(), provN: 0, fb: null, fbAudit: null, lawFit: null, lawFitAfter: null, tri: null,
  };
}

// ---------- bulk (hidden third dimension) ----------
/** A point of the plane, lifted into the tree's dimension. */
export const at3 = (lab: Lab, p: Vec): Vec => [p[0], p[1], ...Array.from({ length: hiddenAxes(lab.spec) }, () => 0)];
/** Emitter site in its domain's own coordinates (3D / 4D when the world has hidden axes). */
export const sliding = (e: EmitterDef): boolean => e.vz !== undefined || e.vw !== undefined;
/**
 * Where the emitter is at its own local time `tl` (default: now). A sliding source moves only along the hidden axes
 * (domain-local length per local second), so every pulse leaves from where the source was when IT fired.
 */
export const traveling = (e: EmitterDef): boolean => e.vx !== undefined || e.vy !== undefined;
export const moving = (e: EmitterDef): boolean => sliding(e) || traveling(e);
/** Local seconds until a travelling source reaches the edge of its box and parks (0 if it starts outside it). */
export function parkTime(spec: WorldSpec, e: EmitterDef): number {
  const b = moveBox(spec, e.domain);
  const lim = (p: number, v: number, c: number) => (v === 0 ? Infinity : v > 0 ? (c + b.h - p) / v : (p - (c - b.h)) / -v);
  return Math.max(0, Math.min(lim(e.pos[0], e.vx ?? 0, b.cx), lim(e.pos[1], e.vy ?? 0, b.cy)));
}
/**
 * Where the emitter is at its own local time `tl` (default: now). A sliding source moves along the hidden axes and a
 * travelling one through the plane, in a straight line, until it parks at the edge of its box (domain-local length
 * per local second), so every pulse leaves from where the source was when IT fired.
 */
export const emitterPos = (lab: Lab, e: EmitterDef, tl?: number): Vec => {
  const h = hiddenAxes(lab.spec);
  const mv = moving(e);
  if (!mv) return h === 0 ? e.pos : h === 1 ? [e.pos[0], e.pos[1], clamp(e.z ?? 0, -DEPTH_CAP, DEPTH_CAP)] : [e.pos[0], e.pos[1], clamp(e.z ?? 0, -DEPTH_CAP, DEPTH_CAP), clamp(e.w ?? 0, -DEPTH_CAP, DEPTH_CAP)];
  const t = tl ?? lab.tree.toLocalTime(e.domain, lab.t);
  let x = e.pos[0], y = e.pos[1];
  if (traveling(e)) { const tt = Math.min(Math.max(t, 0), parkTime(lab.spec, e)); x += (e.vx ?? 0) * tt; y += (e.vy ?? 0) * tt; }
  if (h === 0) return [x, y];
  const z = clamp((e.z ?? 0) + (e.vz ?? 0) * t, -DEPTH_CAP, DEPTH_CAP), w = clamp((e.w ?? 0) + (e.vw ?? 0) * t, -DEPTH_CAP, DEPTH_CAP);
  return h === 1 ? [x, y, z] : [x, y, z, w];
};
/** A travelling source's speed in ROOT length per ROOT second at root time t (domain scale and clock rate included). */
export function moveSpeed(lab: Lab, e: EmitterDef, t: number = lab.t): number {
  if (!traveling(e)) return 0;
  const d = lab.tree.get(e.domain);
  return Math.hypot(e.vx ?? 0, e.vy ?? 0) * d.rootPerLocal * lab.tree.rateToRoot(d, t);
}
const canMove = (lab: Lab, e: EmitterDef | undefined): e is EmitterDef => !!e && !e.relay && !e.fb && !lab.spec.emitters.some((o) => o.fb?.from === e.id);
/** Step a free emitter's travel along x or y by `dir` x 1 (domain-local length per second); false for relays and loops. */
export function travel(lab: Lab, sel: Sel, axis: "x" | "y", dir: number): boolean {
  const e = sel.kind === "emitter" ? lab.spec.emitters.find((q) => q.id === sel.id) : undefined;
  if (!canMove(lab, e)) return false;
  let vx = e.vx ?? 0, vy = e.vy ?? 0;
  if (axis === "x") vx += dir; else vy += dir;
  const m = Math.hypot(vx, vy);
  if (m > MOVE_MAX) { vx = Math.trunc((vx / m) * MOVE_MAX * 100) / 100; vy = Math.trunc((vy / m) * MOVE_MAX * 100) / 100; } // truncate: rounding up could cross the cap
  vx = Math.round(vx * 100) / 100; vy = Math.round(vy * 100) / 100;
  if (vx === 0) delete e.vx; else e.vx = vx;
  if (vy === 0) delete e.vy; else e.vy = vy;
  rebuild(lab);
  return true;
}
export const TRAVEL_STEPS: [number, number][] = [[0, 0], [3, 0], [6, 0], [12, 0], [0, -6], [-6, 0], [0, 6]];
/** Cycle a free emitter through the travel presets (the MOVE button); null if it cannot travel. */
export function cycleTravel(lab: Lab, sel: Sel): [number, number] | null {
  const e = sel.kind === "emitter" ? lab.spec.emitters.find((q) => q.id === sel.id) : undefined;
  if (!canMove(lab, e)) return null;
  const i = TRAVEL_STEPS.findIndex(([x, y]) => x === (e.vx ?? 0) && y === (e.vy ?? 0));
  const next = TRAVEL_STEPS[(i + 1) % TRAVEL_STEPS.length];
  if (next[0] === 0) delete e.vx; else e.vx = next[0];
  if (next[1] === 0) delete e.vy; else e.vy = next[1];
  rebuild(lab);
  return next;
}

/** Step a free emitter's slide along a hidden axis by `dir` x 0.5; false if it cannot slide (flat world, relay, loop). */
export function slide(lab: Lab, sel: Sel, axis: "z" | "w", dir: number): boolean {
  const h = hiddenAxes(lab.spec);
  if (sel.kind !== "emitter" || h === 0 || (axis === "w" && h < 2)) return false;
  const e = lab.spec.emitters.find((x) => x.id === sel.id);
  if (!e || e.relay || e.fb || lab.spec.emitters.some((o) => o.fb?.from === e.id)) return false;
  const cur = (axis === "z" ? e.vz : e.vw) ?? 0;
  const v = clamp(Math.round((cur + dir * 0.5) * 100) / 100, -SLIDE_MAX, SLIDE_MAX);
  if (axis === "z") { if (v === 0) delete e.vz; else e.vz = v; } else if (v === 0) delete e.vw; else e.vw = v;
  rebuild(lab);
  return true;
}
/** Cycle a free emitter's z slide through 0, +1, +2, -1, -2 (the SLIDE button). */
export function cycleSlide(lab: Lab, sel: Sel): number | null {
  const e = sel.kind === "emitter" ? lab.spec.emitters.find((x) => x.id === sel.id) : undefined;
  if (!e || hiddenAxes(lab.spec) === 0 || e.relay || e.fb || lab.spec.emitters.some((o) => o.fb?.from === e.id)) return null;
  const steps = [0, 1, 2, -1, -2], cur = e.vz ?? 0, i = steps.indexOf(cur);
  const next = steps[(i + 1) % steps.length];
  if (next === 0) delete e.vz; else e.vz = next;
  rebuild(lab);
  return next;
}
/** The probe's hidden coordinates (none, z, or z and w). */
export const probeHidden = (lab: Lab): number[] => [lab.probeZ, lab.probeW].slice(0, hiddenAxes(lab.spec));
export const probeSite = (lab: Lab): Vec => [lab.probe[0], lab.probe[1], ...probeHidden(lab)];
/** Straight-line root distance between two root-frame points of the tree's dimension. */
export const dist = (a: Vec, b: Vec): number => Math.hypot(...a.map((x, i) => x - (b[i] ?? 0)));

export const DEPTH_MAX = 40;

/** Lift the world into / out of the hidden dimension. Keeps the laws honest: space of 3 wants flux ~ r^-2. */
export function toggleBulk(lab: Lab): boolean {
  if (lab.spec.bulk) {
    delete lab.spec.bulk;
    delete lab.spec.bulk2;
    for (const e of lab.spec.emitters) { delete e.z; delete e.w; }
    lab.probeZ = 0; lab.probeW = 0;
    if (lab.spec.laws && (lab.spec.laws.dim === 3 || lab.spec.laws.dim === 4)) lab.spec.laws = { ...lab.spec.laws, dim: 2 };
  } else {
    lab.spec.bulk = true;
    const cur = lawsOf(lab.spec);
    if (cur.dim === 2) lab.spec.laws = { ...cur, dim: 3 };
  }
  if (lab.spec.laws && isLawful(lab.spec.laws)) delete lab.spec.laws;
  rebuild(lab);
  return lab.spec.bulk === true;
}

/**
 * Step the hidden dimensions: flat -> one hidden axis (3D) -> two (4D) -> flat. Space of D dimensions wants flux
 * ~ r^-(D-1), so a lawful world's DIM follows (2, 3, 4). Returns the number of hidden axes now.
 */
export function cycleBulk(lab: Lab): number {
  const h = hiddenAxes(lab.spec);
  if (h === 0 || h === 2) {
    toggleBulk(lab);
    return hiddenAxes(lab.spec);
  }
  lab.spec.bulk2 = true;
  const cur = lawsOf(lab.spec);
  if (cur.dim === 3) lab.spec.laws = { ...cur, dim: 4 };
  if (lab.spec.laws && isLawful(lab.spec.laws)) delete lab.spec.laws;
  rebuild(lab);
  return 2;
}

/** Move the selection along a hidden axis by `dz` (emitters and the probe). False if not allowed. */
export function setDepth(lab: Lab, sel: Sel, dz: number, axis: "z" | "w" = "z"): boolean {
  const h = hiddenAxes(lab.spec);
  if (h === 0 || (axis === "w" && h < 2)) return false;
  if (sel.kind === "probe") {
    if (axis === "z") lab.probeZ = clamp(lab.probeZ + dz, -DEPTH_MAX, DEPTH_MAX);
    else lab.probeW = clamp(lab.probeW + dz, -DEPTH_MAX, DEPTH_MAX);
    lab.arrivals.clear(); lab.rays.clear(); lab.bent.clear();
    return true;
  }
  if (sel.kind !== "emitter") return false;
  const e = lab.spec.emitters.find((x) => x.id === sel.id);
  if (!e) return false;
  const v = clamp((axis === "z" ? e.z ?? 0 : e.w ?? 0) + dz, -DEPTH_MAX, DEPTH_MAX);
  if (axis === "z") { if (v === 0) delete e.z; else e.z = v; } else if (v === 0) delete e.w; else e.w = v;
  rebuild(lab);
  return true;
}

export function rebuild(lab: Lab): void {
  lab.tree = buildTree(lab.spec);
  lab.heat = null;
  lab.arrivals.clear();
  lab.rays.clear();
  lab.fields.clear();
  lab.bent.clear();
  lab.launches.clear();
  lab.prov.clear();
  lab.fb = null;
  lab.fbAudit = null;
  lab.lawFit = null;
  lab.lawFitAfter = null;
  lab.tri = null;
  lab.rev++;
}

export function addDomain(lab: Lab, kind: "fast" | "well" | "micro", at: Vec): string | null {
  if (lab.spec.domains.length >= LIMITS.domains) return null;
  const parent = lab.tree.domainAt(at3(lab, at));
  if (kind === "micro" && !parent.parent) return null;
  const rpl = parent.rootPerLocal;
  const scale = kind === "micro" ? 8 : 1;
  let extentRoot = kind === "micro" ? 5 : 14;
  if (parent.parent) extentRoot = Math.min(extentRoot, parent.radiusRoot * 0.6);
  const o = lab.tree.toLocalPos(parent.id, at3(lab, at));
  const def: DomainDef = {
    id: `d${lab.seq++}`, parent: parent.id, origin: [o[0], o[1]], scale,
    extent: extentRoot / rpl, echoSpeed: (lab.spec.rootSpeed * scale) / rpl,
    rate: kind === "fast" ? 3 : kind === "micro" ? 2 : 1,
    shearMin: kind === "well" ? 0.2 : null, changes: [],
  };
  lab.spec.domains.push(def);
  rebuild(lab);
  return def.id;
}

export function addEmitter(lab: Lab, at: Vec): string | null {
  if (lab.spec.emitters.length >= LIMITS.emitters) return null;
  const dom = lab.tree.domainAt(at3(lab, at));
  const o = lab.tree.toLocalPos(dom.id, at3(lab, at));
  const period = 4 * lab.tree.rateToRoot(dom, 0);
  const n = lab.spec.emitters.length;
  const def: EmitterDef = {
    id: `e${lab.seq++}`, domain: dom.id, pos: [o[0], o[1]], period, phase: (n * 0.7) % period,
    hue: (190 + n * 67) % 360,
  };
  lab.spec.emitters.push(def);
  rebuild(lab);
  return def.id;
}

export function hitTest(lab: Lab, at: Vec): Sel | null {
  if (Math.hypot(at[0] - lab.probe[0], at[1] - lab.probe[1]) < 3) return { kind: "probe", id: "probe" };
  let best: Sel | null = null, bd = 3;
  for (const e of lab.spec.emitters) {
    const p = lab.tree.toRootPos(e.domain, emitterPos(lab, e));
    const d = Math.hypot(p[0] - at[0], p[1] - at[1]);
    if (d < bd) { bd = d; best = { kind: "emitter", id: e.id }; }
  }
  if (best) return best;
  const dom = lab.tree.domainAt(at3(lab, at));
  return dom.parent ? { kind: "domain", id: dom.id } : null;
}

export function moveSel(lab: Lab, sel: Sel, to: Vec): void {
  const at = clampPt(to);
  if (sel.kind === "probe") { lab.probe = at; lab.arrivals.clear(); lab.rays.clear(); lab.bent.clear(); return; }
  if (sel.kind === "emitter") {
    const e = lab.spec.emitters.find((x) => x.id === sel.id);
    if (!e) return;
    const o = lab.tree.toLocalPos(e.domain, at3(lab, at));
    if (traveling(e)) {
      // the source is dropped where it is NOW: shift its whole line by the same amount
      const cur = emitterPos(lab, e);
      e.pos = [e.pos[0] + o[0] - cur[0], e.pos[1] + o[1] - cur[1]];
    } else e.pos = [o[0], o[1]];
  } else {
    const d = lab.spec.domains.find((x) => x.id === sel.id);
    if (!d) return;
    const o = lab.tree.toLocalPos(d.parent, at3(lab, at));
    d.origin = [o[0], o[1]];
  }
  rebuild(lab);
}

export function removeSel(lab: Lab, sel: Sel): void {
  if (sel.kind === "emitter") {
    pruneEmitters(lab, new Set([sel.id]));
  } else if (sel.kind === "domain") {
    const dead = new Set<string>([sel.id]);
    for (const d of lab.spec.domains) if (dead.has(d.parent)) dead.add(d.id); // parents precede children
    lab.spec.domains = lab.spec.domains.filter((d) => !dead.has(d.id));
    pruneEmitters(lab, new Set(lab.spec.emitters.filter((e) => dead.has(e.domain)).map((e) => e.id)));
  } else return;
  if (lab.sel && lab.sel.id === sel.id) lab.sel = null;
  rebuild(lab);
}

/** Remove emitters, everything that relays them (transitively), and their cuts. */
function pruneEmitters(lab: Lab, dead: Set<string>): void {
  for (let grew = true; grew;) {
    grew = false;
    for (const e of lab.spec.emitters) if (!dead.has(e.id) && e.relay && dead.has(e.relay.from)) { dead.add(e.id); grew = true; }
  }
  lab.spec.emitters = lab.spec.emitters.filter((e) => !dead.has(e.id));
  for (const e of lab.spec.emitters) if (e.fb && dead.has(e.fb.from)) delete e.fb;
  if (lab.spec.cuts) {
    lab.spec.cuts = lab.spec.cuts.filter((c) => !dead.has(c.emitter));
    if (lab.spec.cuts.length === 0) delete lab.spec.cuts;
  }
  if (lab.sel && dead.has(lab.sel.id)) lab.sel = null;
}

export type Knob = "size" | "rate" | "period";
export function adjust(lab: Lab, sel: Sel, what: Knob, dir: 1 | -1): void {
  if (sel.kind === "domain") {
    const d = lab.spec.domains.find((x) => x.id === sel.id);
    if (!d) return;
    if (what === "size") d.extent = clamp(d.extent * Math.pow(1.12, dir), 1, 60);
    else if (what === "rate") d.rate = clamp(d.rate * Math.pow(1.25, dir), 0.2, 8);
    else return;
  } else if (sel.kind === "emitter" && what === "period") {
    const e = lab.spec.emitters.find((x) => x.id === sel.id);
    if (!e) return;
    if (e.relay) e.relay.delay = clamp(Math.max(0.1, e.relay.delay) * Math.pow(1.25, -dir), 0, 30);
    else if (e.zeta !== undefined) e.zeta = clamp(Math.round(e.zeta * Math.pow(1.15, dir) * 1000) / 1000, LIMITS.zetaMin, LIMITS.zetaMax);
    else e.period = clamp(e.period * Math.pow(1.15, dir), 0.8, 60);
  } else return;
  rebuild(lab);
}

/** Schedule a clock-drift event for a domain at the current scrub time. False if it would predate an earlier drift. */
export function driftRate(lab: Lab, sel: Sel, factor: number): boolean {
  if (sel.kind !== "domain") return false;
  const d = lab.spec.domains.find((x) => x.id === sel.id);
  const dom = lab.tree.get(sel.id);
  if (!d || !dom.parent) return false;
  const pt = lab.tree.toLocalTime(dom.parent.id, lab.t);
  const last = d.changes[d.changes.length - 1];
  if (last && pt < last[0]) return false;
  const next = clamp(dom.clock.rateAt(pt) * factor, 0.2, 8);
  if (last && pt === last[0]) last[1] = next;
  else {
    if (d.changes.length >= LIMITS.changes) return false;
    d.changes.push([pt, next]);
  }
  rebuild(lab);
  return true;
}

const cutKey = (id: string, k: number) => `${id}|${k}`;
export const isCut = (lab: Lab, id: string, k: number): boolean => !!lab.spec.cuts?.some((c) => c.emitter === id && c.k === k);

/**
 * When pulse k of an emitter really launches. Free-running emitters follow their own clock; a relay launches
 * `delay` (its own local time) after the source's pulse k reaches it. Cut pulses, and pulses a cut would have
 * caused, never happen (null). `ignoreOwnCut` gives the nominal time of a cut pulse (for drawing the cut).
 */
export function launchOf(lab: Lab, id: string, k: number, ignoreOwnCut = false): Launch | null {
  if (k >= FB_BASE) {
    const p = feedbackOf(lab).byKey.get(cutKey(id, k));
    return p ? { launchLocal: p.launchLocal, launchRoot: p.launchRoot } : null;
  }
  const key = cutKey(id, k);
  if (!ignoreOwnCut) {
    const hit = lab.launches.get(key);
    if (hit !== undefined) return hit;
  }
  const p0 = lab.provN;
  const e = lab.spec.emitters.find((x) => x.id === id);
  let out: Launch | null = null;
  if (e && (ignoreOwnCut || !isCut(lab, id, k))) {
    if (!e.relay) {
      const launchLocal = pulseLocal(e, k);
      if (Number.isFinite(launchLocal)) out = { launchLocal, launchRoot: lab.tree.toRootTime(e.domain, launchLocal) };
    } else {
      const src = lab.spec.emitters.find((x) => x.id === e.relay?.from);
      const sl = src ? launchOf(lab, src.id, k) : null;
      if (src && sl) {
        const heardAt = heardAtRelay(lab, e, src, k, sl, ignoreOwnCut);
        const launchLocal = lab.tree.toLocalTime(e.domain, heardAt) + e.relay.delay;
        out = { launchLocal, launchRoot: lab.tree.toRootTime(e.domain, launchLocal) };
      }
    }
  }
  if (!ignoreOwnCut) {
    if (lab.provN === p0) {
      lab.launches.set(key, out);
      // a pulse that was handed out on the chord is now exact: everything derived from the old launch is stale
      if (lab.prov.delete(key)) dropDerived(lab, key);
    } else lab.prov.add(key);
  }
  return out;
}

/** Root time at which relay `e` hears pulse k of `src`: the chord, or under PATH·BENT the Fermat field if that is faster. */
function heardAtRelay(lab: Lab, e: EmitterDef, src: EmitterDef, k: number, sl: Launch, quiet: boolean): number {
  const to = { domain: e.domain, pos: emitterPos(lab, e) };
  const chord = march(lab.tree, { domain: src.domain, pos: emitterPos(lab, src, sl.launchLocal) }, sl.launchLocal, to, MARCH).rootTime;
  // feedback worlds keep straight relay launches (their cascade seeds every pulse up to TMAX); a medium with no domains has no detours
  if (!isBent(lab) || hasFeedback(lab) || lab.tree.domains().length === 0) return chord;
  const cause: Emission = { emitter: src.id, hue: src.hue, k, domain: src.domain, pos: emitterPos(lab, src, sl.launchLocal), launchLocal: sl.launchLocal, launchRoot: sl.launchRoot };
  const f = fieldOf(lab, cause, !!lab.exact);
  if (!f) { if (!quiet) lab.provN++; return chord; }
  return Math.min(chord, sampleField(f, BOX_MIN, BOX_MAX, lab.tree.toRootPos(e.domain, to.pos)));
}

/** Forget everything computed from a pulse's old (provisional) launch. */
function dropDerived(lab: Lab, key: string): void {
  lab.arrivals.delete(key); lab.rays.delete(key); lab.bent.delete(key); lab.fields.delete(key);
  lab.fb = null; lab.fbAudit = null; lab.tri = null; lab.lawFit = null; lab.lawFitAfter = null;
}

/** Pulse k of an emitter as an Emission (null if it never launches). */
export function emissionOf(lab: Lab, e: EmitterDef, k: number): Emission | null {
  const L = launchOf(lab, e.id, k);
  return L ? { emitter: e.id, hue: e.hue, k, domain: e.domain, pos: emitterPos(lab, e, L.launchLocal), launchLocal: L.launchLocal, launchRoot: L.launchRoot } : null;
}

/** True while a relay pulse's launch is still the chord's (a bent cause field has not been solved yet). */
export const isProvisional = (lab: Lab, id: string, k: number): boolean => { launchOf(lab, id, k); return lab.prov.has(cutKey(id, k)); };

/** The next unsolved field that stands between a provisional relay launch and its exact value (upstream first), or null. */
function blocker(lab: Lab, id: string, k: number, depth = 0): Emission | null {
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e || !e.relay || depth > lab.spec.emitters.length) return null;
  const src = lab.spec.emitters.find((x) => x.id === e.relay?.from);
  if (!src || !isProvisional(lab, id, k)) return null;
  const up = blocker(lab, src.id, k, depth + 1);
  if (up) return up;
  const cause = emissionOf(lab, src, k);
  return cause && !fieldOf(lab, cause) ? cause : null;
}

// ---------- schedules: a metronome or the zeta zeros ----------
/** Local launch time of independent pulse k (1-based) of a free-running emitter. Infinity past the zero table. */
export function pulseLocal(e: EmitterDef, k: number): number {
  return e.zeta !== undefined ? e.phase + e.zeta * zetaZero(k) : e.phase + k * e.period;
}
/** Index of the newest independent pulse launched by local time tl (0 = none yet). */
export function pulseCount(e: EmitterDef, tl: number): number {
  if (e.zeta !== undefined) return zeroCountUpTo((tl - e.phase) / e.zeta);
  return Math.floor((tl - e.phase) / e.period);
}

/** Root of a relay chain: the free-running emitter that ultimately drives it. */
function driver(lab: Lab, e: EmitterDef): EmitterDef {
  let x = e;
  for (let n = 0; x.relay && n <= lab.spec.emitters.length; n++) {
    const up = lab.spec.emitters.find((q) => q.id === x.relay?.from);
    if (!up) break;
    x = up;
  }
  return x;
}

/** The latest `per` emissions of every emitter that have launched by root time `tRoot`. */
export function emissionsUpTo(lab: Lab, tRoot: number, per: number): Emission[] {
  const out: Emission[] = [];
  for (const e of lab.spec.emitters) {
    const d = driver(lab, e);
    const tl = lab.tree.toLocalTime(d.domain, tRoot);
    const kmax = pulseCount(d, tl);
    // a relay lags its driver by flight time + delay: scan back until `per` pulses have actually launched
    const kmin = e.relay ? Math.max(1, kmax - 400) : Math.max(1, kmax - per + 1);
    let n = 0;
    for (let k = kmax; k >= kmin && n < per; k--) {
      const L = launchOf(lab, e.id, k);
      if (!L || (e.relay && L.launchRoot > tRoot)) continue;
      n++;
      out.push({ emitter: e.id, hue: e.hue, k, domain: e.domain, pos: emitterPos(lab, e, L.launchLocal), launchLocal: L.launchLocal, launchRoot: L.launchRoot });
    }
  }
  // feedback echoes: the newest `per` of each emitter that have launched by tRoot
  const fb = feedbackOf(lab);
  if (fb.result.pulses.length > 0) {
    for (const e of lab.spec.emitters) {
      const list = fb.byNode.get(e.id);
      if (!list) continue;
      let n = 0;
      for (let i = list.length - 1; i >= 0 && n < per; i--) {
        const p = list[i];
        if (p.launchRoot > tRoot) continue;
        n++;
        out.push({ emitter: e.id, hue: e.hue, k: p.k, domain: e.domain, pos: emitterPos(lab, e, p.launchLocal), launchLocal: p.launchLocal, launchRoot: p.launchRoot, amp: p.amp, cause: p.cause });
      }
    }
  }
  return out;
}

/** Flatten a domain's clock: remove every scheduled drift (its rate stays at the initial value). */
export function clearDrifts(lab: Lab, id: string): boolean {
  const d = lab.spec.domains.find((x) => x.id === id);
  if (!d || d.changes.length === 0) return false;
  d.changes = [];
  rebuild(lab);
  return true;
}

// ---------- arithmetic reference (zeta beacons) ----------
export const hasZeta = (lab: Lab): boolean => lab.spec.emitters.some((e) => e.zeta !== undefined);

/** Switch a free-running emitter between a metronome and the zeta zeros. Relays follow their source and cannot. */
export function toggleZeta(lab: Lab, id: string): boolean | null {
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e || e.relay) return null;
  if (e.zeta !== undefined) delete e.zeta; else e.zeta = 1;
  rebuild(lab);
  return e.zeta !== undefined;
}

export interface ZetaFix {
  emitter: string;
  /** consecutive pulses heard, and the true index of the first */
  heard: number;
  firstK: number;
  fix: BeaconFix | null;
  /** did the blind identification name the right zeros? */
  identified: boolean;
  /** sender clock rate estimated from the heard times alone, and the real one (local s per root s) */
  rateEst: number;
  rateTrue: number;
  /** residual as a fraction of the mean gap between heard pulses */
  deviation: number;
  verdict: "listening" | "ambiguous" | "baseline" | "bent" | "broken";
}

/** Blind calibration of a zeta beacon from what the probe has actually heard (default: selected, else first). */
export function zetaFix(lab: Lab, emitterId?: string): ZetaFix | null {
  const id = emitterId ?? (lab.sel?.kind === "emitter" && lab.spec.emitters.find((e) => e.id === lab.sel?.id)?.zeta !== undefined
    ? lab.sel.id : lab.spec.emitters.find((e) => e.zeta !== undefined)?.id);
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e || e.zeta === undefined) return null;
  const heard = emissionsUpTo(lab, lab.t, 14).filter((m) => m.emitter === e.id && m.k < FB_BASE)
    .map((m) => ({ m, a: arrivalAt(lab, m) })).filter((x) => x.a <= lab.t).sort((x, y) => x.m.k - y.m.k);
  // the longest run of consecutive indices ending at the newest heard pulse
  const run: typeof heard = [];
  for (let i = heard.length - 1; i >= 0; i--) {
    if (run.length > 0 && heard[i].m.k !== run[0].m.k - 1) break;
    run.unshift(heard[i]);
  }
  const dom = lab.tree.get(e.domain);
  const base: ZetaFix = { emitter: e.id, heard: run.length, firstK: run[0]?.m.k ?? 0, fix: null, identified: false, rateEst: NaN, rateTrue: NaN, deviation: NaN, verdict: "listening" };
  if (run.length < 5) return base;
  const fix = calibrateBeacon(run.map((x) => x.a));
  if (!fix) return base;
  const mid = run[Math.floor(run.length / 2)].m.launchRoot;
  const gap = (run[run.length - 1].a - run[0].a) / (run.length - 1);
  const deviation = fix.residual / gap;
  // a badly misfitting beacon is simply broken; "ambiguous" is only for a clean fit that several zeros explain equally well
  const verdict: ZetaFix["verdict"] = deviation >= 0.03 ? "broken" : deviation >= 0.003 ? "bent" : fix.confidence < 1.5 ? "ambiguous" : "baseline";
  return {
    ...base, fix, identified: fix.offset === base.firstK, rateEst: e.zeta / fix.slope, rateTrue: lab.tree.rateToRoot(dom, mid), deviation, verdict,
  };
}

// ---------- feedback (cycles of cause and effect) ----------
const EMPTY_FB: FbResult = { pulses: [], injected: 0, emitted: 0, peak: 0, faded: 0, saturated: false, truncated: false };

export const hasFeedback = (lab: Lab): boolean => lab.spec.emitters.some((e) => e.fb !== undefined);
/** Pulses that are not echoes (clock pulses, relay pulses) can be cut; echoes are effects, so cut their cause. */
export const isEcho = (k: number): boolean => k >= FB_BASE;

function fbGraph(lab: Lab): { nodes: FbNode[]; edges: FbEdge[] } {
  const nodes: FbNode[] = lab.spec.emitters.map((e) => ({ id: e.id, site: { domain: e.domain, pos: emitterPos(lab, e, 0) } }));
  const edges: FbEdge[] = [];
  for (const e of lab.spec.emitters) if (e.fb) edges.push({ from: e.fb.from, to: e.id, delay: e.fb.delay, gain: e.fb.gain });
  return { nodes, edges };
}

/** Every independent (clock or relay) pulse of `e` that launches by TMAX, cuts honoured. */
function seedsOf(lab: Lab, e: EmitterDef): FbSeed[] {
  const d = driver(lab, e);
  const kmax = pulseCount(d, lab.tree.toLocalTime(d.domain, TMAX));
  const out: FbSeed[] = [];
  for (let k = 1; k <= kmax; k++) {
    const L = launchOf(lab, e.id, k);
    if (L && L.launchRoot <= TMAX) out.push({ node: e.id, key: cutKey(e.id, k), launchLocal: L.launchLocal, launchRoot: L.launchRoot });
  }
  return out;
}

/** The full echo cascade of the world (event-driven, deterministic), cached per rev. */
export function feedbackOf(lab: Lab): FbCache {
  if (lab.fb) return lab.fb;
  let cache: FbCache = { result: EMPTY_FB, byNode: new Map(), byKey: new Map() };
  if (hasFeedback(lab)) {
    const { nodes, edges } = fbGraph(lab);
    const from = new Set(edges.map((x) => x.from));
    const seeds = lab.spec.emitters.filter((e) => from.has(e.id)).flatMap((e) => seedsOf(lab, e));
    const result = runFeedback(lab.tree, nodes, edges, seeds, { horizon: TMAX, loss: lawsOf(lab.spec).loss, march: MARCH });
    const byNode = new Map<string, FbEcho[]>(), byKey = new Map<string, FbEcho>();
    for (const p of result.pulses) {
      byKey.set(p.key, p);
      const l = byNode.get(p.node);
      if (l) l.push(p); else byNode.set(p.node, [p]);
    }
    cache = { result, byNode, byKey };
  }
  lab.fb = cache;
  return cache;
}

/** Stability of the feedback graph at the current scrub time (clock drift makes timing a snapshot). */
export function feedbackAudit(lab: Lab): FbAudit {
  const key = `${lab.rev}|${Math.round(lab.t * 2)}`;
  if (lab.fbAudit && lab.fbAudit.key === key) return lab.fbAudit.value;
  const { nodes, edges } = fbGraph(lab);
  const value = analyzeFeedback(lab.tree, nodes, edges, lab.t, lawsOf(lab.spec).loss, MARCH);
  lab.fbAudit = { key, value };
  return value;
}

/** Give emitter `toId` a feedback tap on `fromId` (replacing any it had). `toId` may equal `fromId`. */
export function addFeedback(lab: Lab, fromId: string, toId: string, delay = 1.5, gain = 0.8): boolean {
  const from = lab.spec.emitters.find((e) => e.id === fromId), to = lab.spec.emitters.find((e) => e.id === toId);
  if (!from || !to) return false;
  to.fb = { from: fromId, delay: clamp(delay, 0, LIMITS.fbDelay), gain: clamp(gain, 0.05, LIMITS.fbGain) };
  rebuild(lab);
  return true;
}

export function removeFeedback(lab: Lab, toId: string): boolean {
  const to = lab.spec.emitters.find((e) => e.id === toId);
  if (!to || !to.fb) return false;
  delete to.fb;
  rebuild(lab);
  return true;
}

export function adjustFeedback(lab: Lab, toId: string, what: "gain" | "delay", dir: 1 | -1): boolean {
  const to = lab.spec.emitters.find((e) => e.id === toId);
  if (!to || !to.fb) return false;
  if (what === "gain") to.fb.gain = clamp(Math.round(to.fb.gain * Math.pow(1.08, dir) * 1000) / 1000, 0.05, LIMITS.fbGain);
  else to.fb.delay = clamp(Math.round(Math.max(0.1, to.fb.delay) * Math.pow(1.2, dir) * 1000) / 1000, 0, LIMITS.fbDelay);
  rebuild(lab);
  return true;
}

/** The newest pulse of an emitter that has launched by lab.t (or its first pulse if none yet). */
function latestPulse(lab: Lab, e: EmitterDef): Emission | null {
  const got = emissionsUpTo(lab, lab.t, 1).find((x) => x.emitter === e.id);
  if (got) return got;
  if (e.relay) return null;
  const tl = lab.tree.toLocalTime(e.domain, lab.t);
  const k = Math.max(1, pulseCount(e, tl));
  const L = launchOf(lab, e.id, k);
  return L ? { emitter: e.id, hue: e.hue, k, domain: e.domain, pos: emitterPos(lab, e, L.launchLocal), launchLocal: L.launchLocal, launchRoot: L.launchRoot } : null;
}

/** Toggle a causal intervention: pulse k of `emitterId` never happens. Returns true if it is now cut. */
export function toggleCut(lab: Lab, emitterId: string, k: number): boolean {
  const cuts = lab.spec.cuts ?? (lab.spec.cuts = []);
  const i = cuts.findIndex((c) => c.emitter === emitterId && c.k === k);
  let now = false;
  if (i >= 0) cuts.splice(i, 1);
  else if (cuts.length < LIMITS.cuts) { cuts.push({ emitter: emitterId, k }); now = true; }
  if (cuts.length === 0) delete lab.spec.cuts;
  rebuild(lab);
  return now;
}

export function clearCuts(lab: Lab): void {
  delete lab.spec.cuts;
  rebuild(lab);
}

/** A relay of `fromId` at `at`: it re-emits every pulse it hears, `delay` of its own time later. */
export function addRelay(lab: Lab, at: Vec, fromId: string, delay = 1): string | null {
  const src = lab.spec.emitters.find((e) => e.id === fromId);
  if (!src || lab.spec.emitters.length >= LIMITS.emitters) return null;
  const dom = lab.tree.domainAt(at3(lab, at));
  const o = lab.tree.toLocalPos(dom.id, at3(lab, at));
  const def: EmitterDef = {
    id: `e${lab.seq++}`, domain: dom.id, pos: [o[0], o[1]], period: src.period, phase: 0,
    hue: (src.hue + 47) % 360, relay: { from: fromId, delay },
  };
  lab.spec.emitters.push(def);
  rebuild(lab);
  return def.id;
}

export function rayAt(lab: Lab, em: Emission): Arrival {
  const key = `${em.emitter}|${em.k}`;
  let r = lab.rays.get(key);
  if (!r || !lab.arrivals.has(key)) { // arrivals is the cache's authority: cleared => recompute
    r = march(lab.tree, { domain: em.domain, pos: em.pos }, em.launchLocal, { domain: "root", pos: probeSite(lab) }, MARCH);
    lab.rays.set(key, r);
    lab.arrivals.set(key, r.rootTime);
  }
  return r;
}

/** A bent signal must beat the straight line by this much (s) to count as having gone another way. */
export const BENT_GAIN = 0.01;
export const BENT_N = 40;
export const BOX_MIN: Vec = [0, 0], BOX_MAX: Vec = [SIZE, SIZE];
/** Bent (Fermat) paths are solved on a flat grid; a bulk world uses straight chords. */
export const isBent = (lab: Lab): boolean => lawsOf(lab.spec).path === "bent" && !lab.spec.bulk;

/** Bent-path arrival field of one emission; null until solved (see `pumpFields`). */
export function fieldOf(lab: Lab, em: Emission, build = false): ArrivalField | null {
  const key = `${em.emitter}|${em.k}`;
  let f = lab.fields.get(key);
  if (!f && build) {
    f = fermatField(lab.tree, { domain: em.domain, pos: em.pos }, em.launchLocal, BOX_MIN, BOX_MAX, BENT_N);
    lab.fields.set(key, f);
  }
  return f ?? null;
}

/**
 * The route one pulse takes to a point under the bent law: null when the straight line is as fast. `chord` is the
 * straight line's arrival time. Strength and clarity are read along whatever this returns.
 */
export function bentLeg(tree: StrataTree, f: ArrivalField, from: Site, local: number, to: Vec, chord: number): BentRoute | null {
  if (sampleField(f, BOX_MIN, BOX_MAX, to) >= chord - BENT_GAIN) return null;
  const route = bentRoute(tree, f, BOX_MIN, BOX_MAX, from, local, to);
  return route.trace[route.trace.length - 1][1] < chord - BENT_GAIN / 2 ? route : null;
}

/** Routes per solved field and probe position (a field is dropped whenever its world or launch changes). */
const routes = new WeakMap<ArrivalField, Map<string, BentRoute | null>>();
/** The bent route of an emission to the probe; null = straight (or not solved yet: see `fieldOf`). */
export function routeOf(lab: Lab, em: Emission): BentRoute | null {
  const f = isBent(lab) ? fieldOf(lab, em) : null;
  if (!f) return null;
  let per = routes.get(f);
  if (!per) routes.set(f, per = new Map());
  const key = lab.probe.join(",");
  let route = per.get(key);
  if (route === undefined) {
    route = bentLeg(lab.tree, f, { domain: em.domain, pos: em.pos }, em.launchLocal, lab.probe, rayAt(lab, em).rootTime);
    per.set(key, route);
  }
  return route;
}

/**
 * Arrival of an emission at the probe. Under the bent law: the Fermat field sampled at the probe
 * (never later than the straight chord, which is also a valid path); the chord until the field is solved.
 */
export function arrivalAt(lab: Lab, em: Emission): number {
  const key = `${em.emitter}|${em.k}`;
  if (isBent(lab)) {
    const reused = lab.bent.get(key); // includes flight times the ledger carried over without a field
    if (reused !== undefined) return reused;
    const f = fieldOf(lab, em);
    if (!f) return rayAt(lab, em).rootTime;
    let a = lab.bent.get(key);
    if (a === undefined) {
      a = Math.min(rayAt(lab, em).rootTime, sampleField(f, BOX_MIN, BOX_MAX, lab.probe));
      lab.bent.set(key, a);
    }
    return a;
  }
  const a = lab.arrivals.get(key);
  return a !== undefined ? a : rayAt(lab, em).rootTime;
}

/**
 * Solve missing bent fields, newest first, until the time budget is spent. Returns how many remain.
 * A relay pulse first needs its CAUSE's field (that is what makes its launch exact), then its own.
 */
export function pumpFields(lab: Lab, budgetMs = 10): number {
  if (!isBent(lab)) { lab.pending = 0; return 0; }
  const want = emissionsUpTo(lab, lab.t, 6).filter((e) => lab.t - e.launchRoot < 60).sort((a, b) => b.launchRoot - a.launchRoot);
  const t0 = performance.now();
  let built = 0; // at least one field per call, so every call makes progress however small the budget
  const spent = () => built > 0 && performance.now() - t0 >= budgetMs;
  const seen = new Set<string>();
  let left = 0;
  for (const w of want) {
    const key = cutKey(w.emitter, w.k);
    if (seen.has(key)) continue;
    seen.add(key);
    for (let b = blocker(lab, w.emitter, w.k); b && !spent(); b = blocker(lab, w.emitter, w.k)) { fieldOf(lab, b, true); built++; }
    const e = lab.spec.emitters.find((x) => x.id === w.emitter);
    const em = e ? emissionOf(lab, e, w.k) : null;
    if (!em) continue;
    if (lab.prov.has(key)) { left++; continue; }
    if (fieldOf(lab, em)) continue;
    if (!spent()) { fieldOf(lab, em, true); built++; } else left++;
  }
  lab.pending = left;
  return left;
}

/** True when every bent field the probe's current readings lean on is solved and every launch is exact (always true off PATH·BENT). */
export function bentSettled(lab: Lab): boolean {
  if (!isBent(lab)) return true;
  for (const em of emissionsUpTo(lab, lab.t, 6)) {
    if (lab.t - em.launchRoot >= 60) continue;
    if (lab.prov.has(cutKey(em.emitter, em.k)) || !fieldOf(lab, em)) return false;
  }
  return true;
}

/** Solve everything now (fresh judging labs, tests); the interactive lab uses `pumpFields` with a small budget instead. */
export function settleBent(lab: Lab): void {
  for (let g = 0; g < 20 && !bentSettled(lab); g++) pumpFields(lab, 1e9);
}

/** What the probe's order instrument would read at time t: 0 too few pulses, 1 in order, 2 inverted. */
export function orderAt(lab: Lab, t: number): 0 | 1 | 2 {
  const now = lab.t;
  lab.t = t;
  const m = metrics(lab);
  lab.t = now;
  return m.inversions > 0 ? 2 : m.heard >= 3 ? 1 : 0;
}

/** The order reading a probe standing at p would get now (orderAt's codes); the lab's probe and caches are untouched. */
export const orderAtPos = (lab: Lab, p: Vec): 0 | 1 | 2 => orderAt({ ...lab, probe: p, arrivals: new Map(), rays: new Map() }, lab.t);

export const HAVEN_SPAN = 30;
/** Nearest place to the probe (n×n grid) that hears events in order at every 5 s sample from now to now+span. null = none found. */
export function findHaven(lab: Lab, span = HAVEN_SPAN, n = 24): Vec | null {
  const cell = SIZE / n, d = (p: Vec) => Math.hypot(p[0] - lab.probe[0], p[1] - lab.probe[1]);
  const spots = Array.from({ length: n * n }, (_, i): Vec => [(i % n + 0.5) * cell, (Math.floor(i / n) + 0.5) * cell]).sort((a, b) => d(a) - d(b));
  for (const p of spots) {
    const at: Lab = { ...lab, probe: p, arrivals: new Map(), rays: new Map() };
    let dt = 0;
    while (dt <= span && orderAt(at, lab.t + dt) === 1) dt += 5;
    if (dt > span) return p;
  }
  return null;
}

/** Everything the probe has perceived by lab.t, in perceived order. */
export function perceived(lab: Lab, per = 6): Perceived[] {
  const out: Perceived[] = [];
  for (const em of emissionsUpTo(lab, lab.t, per)) {
    const arrival = arrivalAt(lab, em);
    if (arrival <= lab.t) out.push({ emission: em, arrival, lag: arrival - em.launchRoot });
  }
  return out.sort((a, b) => a.arrival - b.arrival);
}

/** Causal-order reading at the probe: for every relay effect it has heard, did it hear the CAUSE first? */
export interface CausalOrder {
  /** effect pulses heard in the window whose cause pulse exists */
  pairs: number;
  /** pairs where the effect reached the probe (by more than the margin) before its own cause: a causal inversion */
  reversed: number;
  /** the largest such lead, seconds (0 if none) */
  worst: number;
}

/**
 * Effect-before-cause check (straight chords). Relay pulse k is caused by pulse k of its source; in a uniform medium the
 * triangle inequality makes the effect always arrive second, so a reversal means the medium offers the relayed signal a
 * shortcut the direct signal does not have (a slow well on the direct chord, a fast lane on the detour).
 */
export function causalOrder(lab: Lab, window = 12, margin = 0.25): CausalOrder {
  let pairs = 0, reversed = 0, worst = 0;
  for (const p of perceived(lab)) {
    if (p.arrival < lab.t - window) continue;
    const eff = lab.spec.emitters.find((x) => x.id === p.emission.emitter);
    const src = eff?.relay ? lab.spec.emitters.find((x) => x.id === eff.relay?.from) : undefined;
    if (!eff || !src) continue;
    const L = launchOf(lab, src.id, p.emission.k);
    if (!L) continue; // the cause was cut: nothing to order
    const cause: Emission = { emitter: src.id, hue: src.hue, k: p.emission.k, domain: src.domain, pos: emitterPos(lab, src, L.launchLocal), launchLocal: L.launchLocal, launchRoot: L.launchRoot };
    const lead = arrivalAt(lab, cause) - p.arrival;
    pairs++;
    if (lead > margin) { reversed++; worst = Math.max(worst, lead); }
  }
  return { pairs, reversed, worst };
}

export interface Metrics { spread: number; inversions: number; heard: number }

export function metrics(lab: Lab, window = 12): Metrics {
  const ps = perceived(lab).filter((p) => p.arrival >= lab.t - window);
  const latest = new Map<string, Perceived>();
  for (const p of ps) {
    const q = latest.get(p.emission.emitter);
    if (!q || p.arrival > q.arrival) latest.set(p.emission.emitter, p);
  }
  return {
    spread: lagSpread([...latest.values()].map((p) => p.lag)),
    inversions: countInversions(ps.map((p) => ({ emitRoot: p.emission.launchRoot, perceivedAt: p.arrival })), 0.25),
    heard: ps.length,
  };
}

/** Causal landscape of one emitter's latest (or first) emission at lab.t. */
export function computeHeat(lab: Lab, emitterId: string, n = 40): boolean {
  const e = lab.spec.emitters.find((x) => x.id === emitterId);
  if (!e) return false;
  const pulse = latestPulse(lab, e);
  if (!pulse) return false;
  const k = pulse.k;
  const from = { domain: e.domain, pos: emitterPos(lab, e, pulse.launchLocal) }, tEmit = pulse.launchLocal;
  const field = isBent(lab)
    ? fermatField(lab.tree, from, tEmit, BOX_MIN, BOX_MAX, n)
    : arrivalField(lab.tree, from, tEmit, [0, 0], [SIZE, SIZE], n, { maxStep: 1.5 });
  lab.heat = { emitter: emitterId, k, launchLocal: tEmit, field };
  return true;
}

// ---------- Lawbook ----------
export type LawKey = "time" | "medium" | "dim" | "loss" | "noise" | "gauss" | "spread" | "lossPow" | "limit" | "noisePow" | "path";
export const LAW_KEYS: LawKey[] = ["time", "medium", "dim", "loss", "noise", "gauss", "spread", "lossPow", "limit", "noisePow", "path"];

const nextIn = (steps: number[], v: number): number => {
  const i = steps.indexOf(v);
  return steps[(i + 1) % steps.length];
};

/** AUTO (absent) -> each step -> AUTO. A value off the grid joins the cycle at its first step. */
const optCycle = (cur: number | undefined, steps: number[]): number | undefined => {
  if (cur === undefined) return steps[0];
  const i = steps.indexOf(cur);
  return i === steps.length - 1 ? undefined : steps[i + 1];
};

/** Cycle one law to its next value and rebuild the world under it. */
export function cycleLaw(lab: Lab, key: LawKey): Laws {
  const next = nextLaw(lawsOf(lab.spec), key);
  lab.spec.laws = next;
  pruneArrive(lab.spec);
  rebuild(lab);
  return next;
}

// ---------- ARRIVE: ordered, named edits of the arrival-side laws (TIME / MEDIUM / LIMIT) at root times ----------
/** Store an edit list: the first in `arrive`, the rest in `arriveLater`. Several edits get stable designations (ALPHA, BETA ...). */
function putArrives(spec: WorldSpec, list: ArriveDef[]): void {
  if (list.length >= 2) {
    const used = new Set(list.flatMap((a) => (a.name === undefined ? [] : [a.name])));
    const free = ARRIVE_NAMES.filter((n) => !used.has(n));
    for (const a of list) if (a.name === undefined) a.name = free.shift() ?? `E${list.indexOf(a) + 1}`;
  }
  if (list.length === 0) { delete spec.arrive; delete spec.arriveLater; return; }
  spec.arrive = list[0];
  if (list.length > 1) spec.arriveLater = list.slice(1); else delete spec.arriveLater;
}

/** The regime in force just before edit i strikes (what that edit is measured against). */
export const regimeBefore = (spec: WorldSpec, i: number): ArriveRegime => regimeAt(lawsOf(spec), arrivesOf(spec).slice(0, i), Infinity);

/** Drop whatever an edit no longer changes (the laws it strikes on moved under it); an edit with nothing left vanishes. Folds in time order. */
export function pruneArrive(spec: WorldSpec): void {
  const list = arrivesOf(spec);
  if (list.length === 0) return;
  let reg = baseRegime(lawsOf(spec));
  const kept: ArriveDef[] = [];
  for (const a of list) {
    const n: ArriveDef = { ...(a.name === undefined ? {} : { name: a.name }), t: a.t, ...(a.until === undefined ? {} : { until: a.until }), ...(a.front === undefined ? {} : { front: a.front }) };
    if (a.time !== undefined && a.time !== reg.time) n.time = a.time;
    if (a.medium !== undefined && a.medium !== reg.medium) n.medium = a.medium;
    if (a.limit !== undefined && (a.limit === null ? reg.limit !== undefined : a.limit !== reg.limit)) n.limit = a.limit;
    if (n.time === undefined && n.medium === undefined && n.limit === undefined) continue;
    kept.push(n);
    if (a.until === undefined) reg = applyEdit(reg, n);
  }
  putArrives(spec, kept);
}

/** Index of the edit the scrub time is in the era of (the last one that has struck; the first before any strikes); -1 = no edits. */
export function arriveIndex(lab: Lab): number {
  const list = arrivesOf(lab.spec);
  let k = list.length === 0 ? -1 : 0;
  list.forEach((a, i) => { if (a.t <= lab.t) k = i; });
  return k;
}

/** Strike the first ARRIVE change at the scrub time (5..240): TIME flips at that moment. Refuses when one already exists (+ARR adds further ones). */
export function setArrive(lab: Lab): string | null {
  if (lab.spec.arrive) return "one arrival-side change per world: ARRIVE again removes it";
  const base = lawsOf(lab.spec);
  const t = Math.max(ARRIVE_TMIN, Math.min(ARRIVE_TMAX, Math.round(lab.t)));
  lab.spec.arrive = { t, time: base.time === "local" ? "global" : "local" };
  rebuild(lab);
  return null;
}

/** Strike a further change after the last one (and its revert): TIME flips again, relative to the regime then in force. */
export function addArrive(lab: Lab): string | null {
  const list = arrivesOf(lab.spec);
  if (list.length === 0) return "press ARRIVE first";
  if (list.length >= ARRIVE_MAX) return `at most ${ARRIVE_MAX} arrival changes`;
  if (list[0].front) return "a front stands alone: press ARR·FRONT until it is OFF before adding another change";
  const last = list[list.length - 1], end = last.until ?? last.t;
  const t = Math.max(ARRIVE_TMIN, Math.min(ARRIVE_TMAX, Math.round(lab.t)));
  if (t < end + ARRIVE_GAP) return `scrub past t${end} (the last change), then press +ARR`;
  const reg = regimeAt(lawsOf(lab.spec), list, t);
  putArrives(lab.spec, [...list.map((a) => ({ ...a })), { t, time: reg.time === "local" ? "global" : "local" }]);
  rebuild(lab);
  return null;
}

/** Remove the change the scrub time is in the era of (with one change: that one). Later changes are re-checked against what they now strike on. */
export function clearArrive(lab: Lab, index?: number): void {
  const list = arrivesOf(lab.spec).map((a) => ({ ...a }));
  const i = index ?? arriveIndex(lab);
  if (i >= 0 && i < list.length) list.splice(i, 1);
  putArrives(lab.spec, list);
  pruneArrive(lab.spec);
  rebuild(lab);
}

/** Undo the change at the scrub time, or make it permanent again. A later change that becomes redundant is removed (said in the result). */
export function toggleRevert(lab: Lab): string | null {
  const list = arrivesOf(lab.spec), i = arriveIndex(lab);
  if (i < 0) return "press ARRIVE first";
  const a = list[i];
  let note: string | null = null;
  if (a.until !== undefined) delete a.until;
  else {
    const u = Math.min(ARRIVE_TMAX, Math.round(lab.t));
    if (u < a.t + 1) return "scrub past the change, then press REVERT";
    const next = list[i + 1];
    if (next && u + ARRIVE_GAP > next.t) return `scrub before the next change (t${next.t}), then press REVERT`;
    a.until = u;
  }
  const n = list.length;
  pruneArrive(lab.spec);
  if (arrivesOf(lab.spec).length < n) note = "a later change became redundant and was removed";
  rebuild(lab);
  return note;
}
/**
 * ARR·FRONT: the (only) arrival change starts at the probe and spreads at ×0.5 root speed -> ×1 -> ×2 -> ×4 -> ×8 -> OFF (simultaneous again).
 * Returns a refusal or null. A front needs a world with exactly one arrival change (a front world takes no company).
 */
export function cycleArriveFront(lab: Lab): string | null {
  const list = arrivesOf(lab.spec);
  if (list.length === 0) return "press ARRIVE first";
  if (list.length > 1) return "a front stands alone: remove the other changes first";
  const a = lab.spec.arrive as ArriveDef, root = lab.spec.rootSpeed;
  if (!a.front) a.front = { x: Math.round(lab.probe[0] * 10) / 10, y: Math.round(lab.probe[1] * 10) / 10, speed: root * FRONT_STEPS[0] };
  else {
    const i = FRONT_STEPS.findIndex((m) => Math.abs(m * root - a.front!.speed) < 1e-6 * root);
    if (i < 0) a.front = { ...a.front, speed: root * FRONT_STEPS[0] };
    else if (i + 1 >= FRONT_STEPS.length) delete a.front;
    else a.front = { ...a.front, speed: root * FRONT_STEPS[i + 1] };
  }
  rebuild(lab);
  return null;
}
/** Move the arrival front's origin to the probe (in the plane). */
export function moveArriveFront(lab: Lab): boolean {
  const a = lab.spec.arrive;
  if (!a?.front) return false;
  a.front = { ...a.front, x: Math.round(lab.probe[0] * 10) / 10, y: Math.round(lab.probe[1] * 10) / 10 };
  rebuild(lab);
  return true;
}
export type ArriveKnob = "time" | "medium" | "limit";
export const ARRIVE_KNOBS: readonly ArriveKnob[] = ["time", "medium", "limit"];
/** Cycle one knob of the change in force: TIME and MEDIUM  SAME -> flipped -> SAME; LIMIT SAME -> ×1.5 -> ×2 -> ×4 -> (OFF if a limit is declared) -> SAME. "Same" means the regime the change strikes on. A change that changes nothing is removed. */
export function cycleArrive(lab: Lab, knob: ArriveKnob): void {
  const list = arrivesOf(lab.spec), i = arriveIndex(lab);
  if (i < 0) return;
  const reg = regimeBefore(lab.spec, i), n: ArriveDef = { ...list[i] };
  if (knob === "time") { if (n.time === undefined) n.time = reg.time === "local" ? "global" : "local"; else delete n.time; }
  else if (knob === "medium") { if (n.medium === undefined) n.medium = reg.medium === "strata" ? "uniform" : "strata"; else delete n.medium; }
  else {
    const seq: (number | null | undefined)[] = [undefined, ...ARRIVE_LIMIT_STEPS.filter((v) => v !== reg.limit), ...(reg.limit !== undefined ? [null] : [])];
    const k = seq.indexOf(n.limit);
    const nx = seq[(k + 1) % seq.length];
    if (nx === undefined) delete n.limit; else n.limit = nx;
  }
  const next = list.map((a, k) => (k === i ? n : { ...a }));
  putArrives(lab.spec, next);
  pruneArrive(lab.spec);
  rebuild(lab);
}
export const arriveProblems = (spec: WorldSpec): string[] => (spec.arrive ? validateArrives(arrivesOf(spec), lawsOf(spec)) : []);

/** The laws after one click of a knob (pure: the Which-Universe trial turns knobs on a guess, not on the world). */
export function nextLaw(cur: Laws, key: LawKey): Laws {
  const next: Laws = { ...cur };
  if (key === "time") next.time = cur.time === "local" ? "global" : "local";
  else if (key === "medium") next.medium = cur.medium === "strata" ? "uniform" : "strata";
  else if (key === "dim") next.dim = cur.dim >= DIM_MAX ? DIM_MIN : cur.dim + 1;
  else if (key === "loss") next.loss = nextIn(LOSS_STEPS, cur.loss);
  else if (key === "noise") next.noise = nextIn(NOISE_STEPS, cur.noise);
  else if (key === "spread") {
    const i = cur.spread === undefined ? -1 : SPREAD_STEPS.indexOf(cur.spread);
    if (cur.spread !== undefined && i === SPREAD_STEPS.length - 1) delete next.spread;
    else next.spread = SPREAD_STEPS[i + 1];
  }
  else if (key === "lossPow" || key === "limit" || key === "noisePow") {
    const v = optCycle(cur[key], key === "lossPow" ? LOSSPOW_STEPS : key === "limit" ? LIMIT_STEPS : NOISEPOW_STEPS);
    if (v === undefined) delete next[key]; else next[key] = v;
  }
  else if (key === "path") next.path = cur.path === "straight" ? "bent" : "straight";
  else next.gauss = cur.gauss === "holds" ? "leaky" : cur.gauss === "leaky" ? "runaway" : "holds";
  return next;
}

/** Strike an epoch at the scrub time (>= EPOCH_TMIN): the dimension steps up by one (wrapping 6 -> 2), joined flux-continuously. */
export function setEpoch(lab: Lab): void {
  const base = lawsOf(lab.spec);
  const post = fluxPart({ ...base, dim: base.dim >= DIM_MAX ? DIM_MIN : base.dim + 1 });
  lab.spec.epoch = { t: Math.max(EPOCH_TMIN, Math.min(TMAX, Math.round(lab.t))), join: "flux", post };
  rebuild(lab);
}
/** Which change the THEN knobs edit: the last one already struck at the scrub time (the first one before that). One change: always 0. */
export function epochIndex(lab: Lab): number {
  const eps = epochsOf(lab.spec);
  let k = 0;
  for (let i = 0; i < eps.length; i++) if (eps[i].t <= lab.t + 1e-9) k = i;
  return k;
}

/** Remove one law change (default: the one the scrub time is in). Later changes keep their own complete lawbooks. */
export function clearEpoch(lab: Lab, index: number = epochIndex(lab)): void {
  const eps = epochsOf(lab.spec);
  if (index < 0 || index >= eps.length) return;
  eps.splice(index, 1);
  delete lab.spec.epoch;
  delete lab.spec.later;
  if (eps.length > 0) {
    lab.spec.epoch = eps[0];
    if (eps.length > 1) lab.spec.later = eps.slice(1);
  }
  rebuild(lab);
}

/**
 * Strike a FURTHER change at the scrub time: it must come at least EPOCH_GAP after the last one, the world may carry
 * at most EPOCH_LATER_MAX of them, and a front (one spreading change) cannot be followed by another. The new regime
 * starts as a copy of the last one with the dimension stepped up and a flux join. Returns why not, or null when done.
 */
export function addEpoch(lab: Lab): string | null {
  const eps = epochsOf(lab.spec);
  if (eps.length === 0) return "press EPOCH first";
  if (eps[0].front) return "a front stands alone: remove the front (FRONT until OFF) before adding a second change";
  if (eps.length >= 1 + EPOCH_LATER_MAX) return `at most ${1 + EPOCH_LATER_MAX} law changes per world`;
  const t = Math.round(lab.t), last = eps[eps.length - 1];
  if (t > TMAX) return "no room after the end of the timeline";
  if (!(t >= last.t + EPOCH_GAP)) return `scrub past t ${Math.round(last.t)} first: changes come in time order`;
  const prev = lawsAfter(lab.spec);
  const post = fluxPart({ ...prev, dim: prev.dim >= DIM_MAX ? DIM_MIN : prev.dim + 1 });
  lab.spec.later = [...(lab.spec.later ?? []), { t, join: "flux", post }];
  rebuild(lab);
  return null;
}
/** The knobs of the regime after an epoch. dim/gauss/join as before; the rest complete the flux-side lawbook (v1.52). */
export type EpochKnob = "dim" | "gauss" | "join" | "loss" | "noise" | "spread" | "lossPow" | "noisePow";
export const EPOCH_KNOBS: readonly EpochKnob[] = ["dim", "gauss", "join", "loss", "noise", "spread", "lossPow", "noisePow"];

/** Cycle the regime after the epoch: "dim" 2..6, "gauss" holds -> leaky -> runaway, "join" flux <-> energy, "loss" and "noise" through their steps, "spread", "lossPow", "noisePow" AUTO -> steps -> AUTO. */
export function cycleEpoch(lab: Lab, what: EpochKnob, index?: number): void {
  const ep: EpochDef | undefined = epochsOf(lab.spec)[index ?? epochIndex(lab)];
  if (!ep) return;
  if (what === "join") ep.join = ep.join === "flux" ? "energy" : "flux";
  else if (what === "dim") ep.post = { ...ep.post, dim: ep.post.dim >= DIM_MAX ? DIM_MIN : ep.post.dim + 1 };
  else if (what === "loss") ep.post = { ...ep.post, loss: nextIn(LOSS_STEPS, ep.post.loss) };
  else if (what === "noise") ep.post = { ...ep.post, noise: nextIn(NOISE_STEPS, ep.post.noise) };
  else if (what === "spread" || what === "lossPow" || what === "noisePow") {
    const v = optCycle(ep.post[what], what === "spread" ? SPREAD_STEPS : what === "lossPow" ? LOSSPOW_STEPS : NOISEPOW_STEPS);
    const next = { ...ep.post };
    if (v === undefined) delete next[what]; else next[what] = v;
    ep.post = next;
  }
  else ep.post = { ...ep.post, gauss: ep.post.gauss === "holds" ? "leaky" : ep.post.gauss === "leaky" ? "runaway" : "holds" };
  rebuild(lab);
}

/** Front speeds, as multiples of the root echo speed. Past the last one the front is removed (simultaneous change again). */
export const FRONT_STEPS = [0.5, 1, 2, 4, 8];

/** FRONT: OFF -> the change starts at the probe and spreads at x0.5 root speed -> x1 -> x2 -> x4 -> x8 -> OFF (simultaneous again). */
export function cycleFront(lab: Lab): void {
  const ep = lab.spec.epoch;
  if (!ep || (lab.spec.later && lab.spec.later.length > 0)) return;
  const root = lab.spec.rootSpeed;
  if (!ep.front) ep.front = { x: Math.round(lab.probe[0] * 10) / 10, y: Math.round(lab.probe[1] * 10) / 10, speed: root * FRONT_STEPS[0] };
  else {
    const i = FRONT_STEPS.findIndex((m) => Math.abs(m * root - ep.front!.speed) < 1e-6 * root);
    if (i < 0) ep.front = { ...ep.front, speed: root * FRONT_STEPS[0] };
    else if (i + 1 >= FRONT_STEPS.length) delete ep.front;
    else ep.front = { ...ep.front, speed: root * FRONT_STEPS[i + 1] };
  }
  rebuild(lab);
}
/** Trial use: advance a measured front to the next speed step, wrapping around (it is never removed, its origin never moves). */
export function stepFront(lab: Lab): void {
  const ep = lab.spec.epoch;
  if (!ep?.front) return;
  const root = lab.spec.rootSpeed;
  const i = FRONT_STEPS.findIndex((m) => Math.abs(m * root - ep.front!.speed) < 1e-6 * root);
  ep.front = { ...ep.front, speed: root * FRONT_STEPS[(i + 1) % FRONT_STEPS.length] };
  rebuild(lab);
}
/** Move the front's origin to the probe (in the plane). */
export function moveFront(lab: Lab): boolean {
  const ep = lab.spec.epoch;
  if (!ep?.front) return false;
  ep.front = { ...ep.front, x: Math.round(lab.probe[0] * 10) / 10, y: Math.round(lab.probe[1] * 10) / 10 };
  rebuild(lab);
  return true;
}

export function resetLaws(lab: Lab): void {
  delete lab.spec.arrive;
  delete lab.spec.arriveLater;
  delete lab.spec.epoch;
  delete lab.spec.later;
  lab.spec.laws = { ...LAWFUL };
  rebuild(lab);
}

const traceCache = new WeakMap<Lab, { key: string; arr: Arrival }>();
/** A march with its per-step trace, cached for the current revision, probe and pulse (one entry per lab: it is read every frame). */
function tracedRay(lab: Lab, em: Emission): Arrival {
  const key = `${lab.rev}|${probeSite(lab).join(",")}|${em.emitter}|${em.k}`;
  const hit = traceCache.get(lab);
  if (hit && hit.key === key) return hit.arr;
  const arr = march(lab.tree, { domain: em.domain, pos: em.pos }, em.launchLocal, { domain: "root", pos: probeSite(lab) }, { ...MARCH, trace: true });
  traceCache.set(lab, { key, arr });
  return arr;
}

/** Conservation audit of the latest emission of an emitter (default: selected, else first) on its way to the probe. */
export function auditEmitter(lab: Lab, emitterId?: string): { emitter: string; audit: EpochAudit } | null {
  const id = emitterId ?? (lab.sel?.kind === "emitter" ? lab.sel.id : lab.spec.emitters[0]?.id);
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e) return null;
  const em = latestPulse(lab, e);
  return em ? { emitter: e.id, audit: auditPulse(lab, e, em) } : null;
}

/** The audit of one given pulse of an emitter, along the path it takes to the probe (bent worlds: the solved route). */
export function auditPulse(lab: Lab, e: EmitterDef, em: Emission): EpochAudit {
  const route = routeOf(lab, em);
  const audit = auditAlong(lab, e, em, route);
  if (route) {
    const from = lab.tree.toRootPos(e.domain, emitterPos(lab, e, em.launchLocal));
    audit.straight = dist(from, probeSite(lab));
  } else if (isBent(lab) && !fieldOf(lab, em)) audit.solving = true;
  return audit;
}

/**
 * Loss and clarity are summed along the path; spreading uses the path's length. Focusing or defocusing of
 * neighbouring rays is not modelled.
 */
function auditAlong(lab: Lab, e: EmitterDef, em: Emission, route: BentRoute | null): EpochAudit {
  const segments = route ? route.segments : rayAt(lab, em).segments;
  const from = lab.tree.toRootPos(e.domain, emitterPos(lab, e, em.launchLocal));
  const to = probeSite(lab);
  const r = route ? route.length : dist(from, to);
  const dir = from.map((v, i) => ((to[i] ?? 0) - v) / (r || 1));
  /** how far the pulse had got along its path at root time T */
  const got = (T: number): number => (route ? coveredAt(route.trace, T) : reach(lab.tree, from, dir, em.launchRoot, T, r, 1));
  const ep = lab.spec.epoch;
  if (ep && lab.spec.later && lab.spec.later.length > 0) {
    // several regimes: where the shell stood at each change decides the regime of every stretch of the path
    const eps = epochsOf(lab.spec);
    let start = 0;
    while (start < eps.length && em.launchRoot >= eps[start].t) start++;
    const cuts: number[] = [];
    for (let i = start; i < eps.length; i++) cuts.push(got(eps[i].t));
    return auditRegimes(regimesOf(lab.spec), eps.map((q) => q.join), start, cuts, segments, wellIds(lab.spec), ENERGY, r);
  }
  if (ep?.front) {
    // a finite front: the pulse's own clock against each path point's change time decides the regimes it lived in
    const trace = route ? route.trace : tracedRay(lab, em).trace ?? [];
    const { cuts, startsNew } = frontCuts(trace, from, to, ep.t, ep.front, route ? (s) => pointAlong(route.points, s) : undefined);
    return auditCuts(lawsOf(lab.spec), lawsAfter(lab.spec), ep.join, startsNew, cuts, route ? segments : tracedRay(lab, em).segments, wellIds(lab.spec), ENERGY, r);
  }
  // the shell's reach at the change decides which regime each stretch of the path lived under
  if (ep && em.launchRoot < ep.t) return auditEpoch(lawsOf(lab.spec), lawsAfter(lab.spec), ep.join, segments, wellIds(lab.spec), ENERGY, r, got(ep.t));
  const laws = ep ? lawsAfter(lab.spec) : lawsOf(lab.spec);
  return auditRay(laws, segments, wellIds(lab.spec), ENERGY, r);
}

/** Where one pulse stood when a mid-run change struck it (v1.79 law changes; v1.81 arrival-side edits too). */
export interface Strike {
  /** root time of the change as this pulse met it (a finite front: the time its path met the front) */
  t: number;
  /** not launched yet when it struck / in the air / already delivered */
  state: "unlaunched" | "flying" | "arrived";
  /** distance covered along its path at that moment, and the path's whole length */
  s: number;
  of: number;
  /** that spot in the plane (root coordinates) */
  at: [number, number];
  /** true when the path is a bent route */
  bent: boolean;
  /** v1.81: an ARRIVE edit's designation ("the arrival change" when the world has just one); absent for a law (epoch) change */
  what?: string;
  /** v1.81: this moment is the edit being undone (`until`), not struck */
  undo?: boolean;
  /** v1.81: a TIME edit with a front reaches each clock domain separately; the domain this moment belongs to */
  domain?: string;
}

/** Root time at which a traced route has covered distance s (inverse of `coveredAt`). */
function timeAt(trace: readonly (readonly [number, number])[], s: number): number {
  if (trace.length === 0) return 0;
  if (s <= trace[0][0]) return trace[0][1];
  for (let i = 1; i < trace.length; i++) {
    const [s0, t0] = trace[i - 1], [s1, t1] = trace[i];
    if (s <= s1) return t0 + ((t1 - t0) * (s - s0)) / (s1 - s0 || 1);
  }
  return trace[trace.length - 1][1];
}

/**
 * Where a pulse was on its way to the probe when each mid-run change struck it, in the order the changes come.
 * It reads the same path and the same clock as the audit, so the spot is exactly where the audit split the route.
 * A finite front gives one entry per crossing instead. Arrival-side (ARRIVE) edits are located the same way: the
 * tree already carries their regimes, so the pulse's own clock says how far along it was when each one struck or was undone.
 */
export function strikesOf(lab: Lab, e: EmitterDef, em: Emission): Strike[] {
  const eps = epochsOf(lab.spec), arr = arrivesOf(lab.spec);
  if (eps.length === 0 && arr.length === 0) return [];
  const route = routeOf(lab, em), bent = route !== null;
  const from = lab.tree.toRootPos(e.domain, emitterPos(lab, e, em.launchLocal));
  const to = probeSite(lab);
  const r = route ? route.length : dist(from, to);
  const spot = (s: number): [number, number] => {
    if (route) { const q = pointAlong(route.points, s); return [q[0], q[1]]; }
    const f = r > 0 ? Math.min(1, Math.max(0, s / r)) : 0;
    return [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
  };
  const dir = from.map((v, i) => ((to[i] ?? 0) - v) / (r || 1));
  const got = (T: number): number => (route ? coveredAt(route.trace, T) : reach(lab.tree, from, dir, em.launchRoot, T, r, 1));
  const pointAt = route ? (s: number) => pointAlong(route.points, s) : undefined;
  const traceOf = (): readonly (readonly [number, number])[] => (route ? route.trace : tracedRay(lab, em).trace ?? []);
  /** one simultaneous strike at root time T */
  const at = (T: number, extra: Partial<Strike> = {}): Strike => {
    if (em.launchRoot >= T) return { t: T, state: "unlaunched", s: 0, of: r, at: spot(0), bent, ...extra };
    const s = got(T);
    if (s >= r - 1e-9) return { t: T, state: "arrived", s: r, of: r, at: spot(r), bent, ...extra };
    return { t: T, state: "flying", s, of: r, at: spot(s), bent, ...extra };
  };
  const out: Strike[] = [];
  if (eps.length === 1 && eps[0].front) {
    const trace = traceOf();
    const { cuts } = frontCuts(trace, from, to, eps[0].t, eps[0].front, pointAt);
    for (const s of cuts) out.push({ t: timeAt(trace, s), state: "flying", s, of: r, at: spot(s), bent });
  } else for (const q of eps) out.push(at(q.t));

  // ARRIVE edits (v1.81)
  const named = arr.length > 1;
  for (const a of arr) {
    const what = named && a.name ? a.name : "the arrival change";
    const moments: { T: number; undo: boolean }[] = [{ T: a.t, undo: false }, ...(a.until === undefined ? [] : [{ T: a.until, undo: true }])];
    for (const { T, undo } of moments) {
      const tag: Partial<Strike> = { what, ...(undo ? { undo: true } : {}) };
      if (!a.front) { out.push(at(T, tag)); continue; }
      const f = a.front;
      if (a.time !== undefined && a.medium === undefined && a.limit === undefined) {
        // TIME alone: a clock domain is one clock, so each domain the path crosses switches when the front reaches its centre
        const ids = new Set<string>();
        const segs = route ? route.segments : rayAt(lab, em).segments;
        for (const sg of segs) for (const d of lab.tree.get(sg.domain).chain) if (d.parent) ids.add(d.id);
        const per = [...ids].map((id) => at(T + frontShift(a, lab.tree.get(id).centerRoot), { ...tag, domain: id }));
        if (per.length) { out.push(...per); continue; }
        out.push(at(T + frontShift(a, from), tag)); // the path crosses no clock domain: TIME is not felt here
        continue;
      }
      // MEDIUM and LIMIT change point by point: the pulse meets the front where its own clock reaches the retarded time
      const trace = traceOf();
      const { cuts, startsNew } = frontCuts(trace, from, to, T, f, pointAt);
      if (cuts.length === 0) {
        // no crossing: the pulse lived entirely in the new regime (left after the front passed its source) or entirely in the old one (delivered before the front reached the probe)
        out.push(startsNew ? { t: T + frontShift(a, from), state: "unlaunched", s: 0, of: r, at: spot(0), bent, ...tag }
          : { t: T + frontShift(a, to), state: "arrived", s: r, of: r, at: spot(r), bent, ...tag });
      }
      else for (const s of cuts) out.push({ t: timeAt(trace, s), state: "flying", s, of: r, at: spot(s), bent, ...tag });
    }
  }
  return out.sort((x, y) => x.t - y.t);
}

export const ENERGY = 100;

export interface LawFitResult {
  emitter: string;
  fit: SpreadFit;
  /** every (dimension, Gauss law) that spreads the same way: intensity alone cannot choose */
  guesses: LawGuess[];
  declared: { dim: number; gauss: string; loss: number };
  /** information loss per unit length inside shear wells (null: no path crossed a well) */
  noise: number | null;
  /** measured length exponent of absorption (1 = additive) and of the information law; null when nothing was crossed */
  absorbPow: number | null;
  noisePow: number | null;
  /** echo-speed map: speed inside each domain relative to the open medium */
  delay: DelayFit | null;
  /** is the declared pair among the guesses? (it must be: a check that the instrument reads the world honestly) */
  consistent: boolean;
  /** PATH·BENT worlds: how many of the measured paths were read along a bent route (the rest were straight) */
  bent?: { routes: number; of: number };
}

/**
 * Law inference: measure the flux of one emitter's latest pulse at ring of virtual probes (6 radii x 8 bearings),
 * fit intensity ~ r^-n exp(-loss x length inside domains), and list every pair of laws that spreads that way.
 */
export function lawFit(lab: Lab, emitterId?: string, after = false): LawFitResult | null {
  const id = emitterId ?? (lab.sel?.kind === "emitter" ? lab.sel.id : lab.spec.emitters[0]?.id);
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e) return null;
  if (after && !lab.spec.epoch) return null;
  const key = `${lab.rev}|${e.id}`;
  const slot = after ? lab.lawFitAfter : lab.lawFit;
  if (slot && slot.key === key) return slot.value;
  const laws = after ? lawsAfter(lab.spec) : lawsOf(lab.spec), wells = wellIds(lab.spec);
  const here = emitterPos(lab, e, 0), from = lab.tree.toRootPos(e.domain, here);
  const samples: { r: number; intensity: number; parts: number[] }[] = [];
  const noiseS: { fidelity: number; parts: number[] }[] = [], delayS: { D: number; lag: number; per: Record<string, number> }[] = [];
  const t0 = lab.tree.toRootTime(e.domain, 0);
  // PATH·BENT: the fit pulse's Fermat field gives every virtual probe the route it would really be reached by
  const bentOn = isBent(lab) && lab.tree.domains().length > 0;
  const bentField = bentOn ? fieldOf(lab, { emitter: e.id, hue: e.hue, k: 0, domain: e.domain, pos: here, launchLocal: 0, launchRoot: t0 }, true) : null;
  let bentN = 0;
  for (let b = 0; b < 8; b++) {
    const th = (b * Math.PI) / 4;
    for (const r of [4, 8, 14, 22, 32, 44]) {
      const x = from[0] + r * Math.cos(th), y = from[1] + r * Math.sin(th);
      if (x < 0 || x > SIZE || y < 0 || y > SIZE) continue;
      const site: Vec = [x, y, ...probeHidden(lab)];
      const ray = march(lab.tree, { domain: e.domain, pos: here }, 0, { domain: "root", pos: site }, MARCH);
      const route = bentField ? bentLeg(lab.tree, bentField, { domain: e.domain, pos: here }, 0, [x, y], ray.rootTime) : null;
      if (route) bentN++;
      const segs = route ? route.segments : ray.segments;
      const rr = route ? route.length : dist(from, site);
      const arrival = route ? route.trace[route.trace.length - 1][1] : ray.rootTime;
      const a = auditRay(laws, segs, wells, ENERGY, rr);
      const inside: number[] = [], well: number[] = [];
      const per: Record<string, number> = {};
      for (const s of segs) if (s.domain !== "root") { inside.push(s.length); per[s.domain] = (per[s.domain] ?? 0) + s.length; if (wells.has(s.domain)) well.push(s.length); }
      samples.push({ r: rr, intensity: a.intensity, parts: inside });
      noiseS.push({ fidelity: a.fidelity, parts: well });
      delayS.push({ D: rr, lag: arrival - t0, per });
    }
  }
  const fit = fitAbsorption(samples), nf = fitNoisePow(noiseS);
  const value: LawFitResult | null = fit ? {
    emitter: e.id, fit, guesses: consistentLaws(fit.n, 0.08),
    declared: { dim: laws.dim, gauss: laws.spread !== undefined ? `r^-${laws.spread}` : laws.gauss, loss: laws.loss },
    noise: nf ? nf.noise : null, absorbPow: fit.loss === null ? null : fit.pow, noisePow: nf ? nf.pow : null, delay: fitDelay(delayS),
    consistent: laws.spread !== undefined ? Math.abs(fit.n - laws.spread) <= 0.08
      : consistentLaws(fit.n, 0.08).some((g) => g.dim === laws.dim && g.gauss === laws.gauss),
    ...(bentOn ? { bent: { routes: bentN, of: samples.length } } : {}),
  } : null;
  if (after) lab.lawFitAfter = { key, value }; else lab.lawFit = { key, value };
  return value;
}

// ---------- array triangulation (several probes) ----------
export const TRI_R = 16;
/** Residual below this (seconds, RMS) means the arrivals are consistent with a flat uniform medium. */
export const TRI_FLAT = 1e-4;
/** How far the second array is lifted along the hidden axis. */
export const TRI_LIFT = 8;

export interface TriResult {
  emitter: string;
  /** the five array sites (root plane coordinates): the probe and four around it */
  sites: [number, number][];
  /** the latest pulse heard by every site, and its predecessor */
  k: number;
  fix: LocateFix;
  /** truth, for the Observatory's own scoreboard */
  truth: { x: number; y: number; depth: number; t0: number };
  /** in-plane position error, depth error (both root units), emission-time error (s) */
  errPos: number;
  errDepth: number;
  errT0: number;
  /** emitter clock rate (local s per root s) recovered from two consecutive solved emission times, and the real one */
  rateEst: number;
  rateTrue: number;
  /** flat: the uniform-medium model explains the arrivals; warped: it does not, so the numbers above are unreliable */
  verdict: "flat" | "warped";
  /** bulk worlds: a second array lifted TRI_LIFT along the hidden axis removes the mirror ambiguity (signed height) */
  lift: { z: number; w?: number; errZ: number; errW?: number; residual: number } | null;
  /**
   * Bulk worlds: the hidden VELOCITY of the source (root length per root second, signed), from the two consecutive
   * signed hidden fixes, against the truth. `plane` is what the unlifted array alone can say: the rate of change of the
   * unsigned distance from the plane, which reverses sign when a source crosses it.
   */
  drift: { vz: number; vw?: number; errV: number; truthZ: number; truthW?: number; plane: number; planeTrue: number } | null;
  /** A source travelling through the plane: its in-plane velocity (root length per root second) from the two consecutive fixes, against the truth. */
  track: { vx: number; vy: number; truthX: number; truthY: number; errV: number } | null;
  /** PATH·BENT: how many of the array's sites heard the newer pulse by a bent route (the locator still assumes a straight, uniform medium) */
  bent?: { sites: number; of: number };
}

/** The probe plus four neighbours at distance TRI_R, kept inside the world. */
export function triSites(lab: Lab): [number, number][] {
  const cx = clamp(lab.probe[0], TRI_R, SIZE - TRI_R), cy = clamp(lab.probe[1], TRI_R, SIZE - TRI_R);
  return [[cx, cy], [cx + TRI_R, cy], [cx - TRI_R, cy], [cx, cy + TRI_R], [cx, cy - TRI_R]];
}

/**
 * Locate an emitter with an ARRAY of five probes: from the arrival times of two consecutive pulses alone (assuming a
 * flat uniform medium at the root speed) recover its position, its distance from the plane (never its sign), the
 * moment it fired, and, from the two firing times, the rate of its clock. The misfit says whether to trust it.
 * With hidden axes, further arrays lifted TRI_LIFT along each one resolve the SIGNED hidden coordinates (one lifted
 * array per hidden axis: three arrays fix a 4D source completely).
 */
export function triangulate(lab: Lab, emitterId?: string): TriResult | null {
  const id = emitterId ?? (lab.sel?.kind === "emitter" ? lab.sel.id : undefined);
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e) return null;
  const bentOn = isBent(lab) && lab.tree.domains().length > 0;
  // under PATH·BENT the reading changes when another route field is solved, so the solved count is part of the key
  const key = `${lab.rev}|${e.id}|${lab.probe[0]}|${lab.probe[1]}|${lab.probeZ}|${lab.probeW}|${Math.round(lab.t * 2)}${bentOn ? `|${lab.fields.size}` : ""}`;
  if (lab.tri && lab.tri.key === key) return lab.tri.value;
  const sites = triSites(lab), gp = probeHidden(lab), hid = gp.length;
  const at = (g: number[]) => (em: Emission): number[] => sites.map((s) => march(lab.tree, { domain: e.domain, pos: emitterPos(lab, e, em.launchLocal) }, em.launchLocal, { domain: "root", pos: [s[0], s[1], ...g] }, MARCH).rootTime);
  const arrive = at(gp);
  const lifts = gp.map((_, k) => gp.map((v, j) => (j === k ? v + TRI_LIFT : v)));
  const ems = emissionsUpTo(lab, lab.t, 14).filter((m) => m.emitter === e.id && m.k < FB_BASE).sort((a, b) => b.k - a.k);
  let value: TriResult | null = null;
  for (let i = 0; i + 1 < ems.length && !value; i++) {
    const a = ems[i], b = ems[i + 1];
    if (b.k !== a.k - 1) continue;
    let ta = arrive(a), tb = arrive(b), bentSites = 0;
    if (bentOn) {
      // each site hears a pulse when the faster of the straight line and the Fermat route delivers it
      const chordHeard = !ta.some((x) => x > lab.t) && !tb.some((x) => x > lab.t);
      const fA = fieldOf(lab, a, chordHeard), fB = fieldOf(lab, b, chordHeard);
      if (!fA || !fB) continue;
      // a route only counts when it really beats the chord (the grid field alone is accurate to a few hundredths of a second)
      const take = (f: ArrivalField, m: Emission, ts: number[]): { t: number[]; n: number } => {
        let n = 0;
        const t = ts.map((x, i) => {
          const r = bentLeg(lab.tree, f, { domain: m.domain, pos: m.pos }, m.launchLocal, sites[i], x);
          if (!r) return x;
          n++;
          return r.trace[r.trace.length - 1][1];
        });
        return { t, n };
      };
      const na = take(fA, a, ta), nb = take(fB, b, tb);
      bentSites = na.n; ta = na.t; tb = nb.t;
    }
    if (ta.some((x) => x > lab.t) || tb.some((x) => x > lab.t)) continue;
    const fa = locateSource(sites, ta, lab.spec.rootSpeed), fb = locateSource(sites, tb, lab.spec.rootSpeed);
    if (!fa || !fb) continue;
    const pOf = (m: Emission): Vec => lab.tree.toRootPos(e.domain, emitterPos(lab, e, m.launchLocal));
    const p = pOf(a), pb = pOf(b);
    const depOf = (q: Vec) => Math.hypot(...gp.map((g, k) => (q[2 + k] ?? 0) - g));
    const dep = depOf(p);
    const truth = { x: p[0], y: p[1], depth: dep, t0: a.launchRoot };
    const dom = lab.tree.get(e.domain);
    let lift: TriResult["lift"] = null, drift: TriResult["drift"] = null;
    if (hid > 0) {
      // signed hidden fix of one firing: the plane array plus one array lifted along each hidden axis
      const signed = (m: Emission, ts: number[], q: Vec) => {
        const sitesN: number[][] = sites.map((r) => [r[0], r[1], ...gp]);
        const arr = [...ts];
        let heardAll = true;
        for (const g of lifts) {
          for (const r of sites) sitesN.push([r[0], r[1], ...g]);
          const up = at(g)(m);
          if (up.some((x) => x > lab.t)) heardAll = false;
          arr.push(...up);
        }
        const fN = heardAll ? locateND(sitesN, arr, lab.spec.rootSpeed) : null;
        if (!fN) return null;
        const err = fN.pos.slice(2).map((v, k) => Math.abs(v - (q[2 + k] ?? 0)));
        return { fN, err };
      };
      const sa = signed(a, ta, p);
      if (sa) lift = { z: sa.fN.pos[2], ...(hid > 1 ? { w: sa.fN.pos[3] } : {}), errZ: sa.err[0], ...(hid > 1 ? { errW: sa.err[1] } : {}), residual: sa.fN.residual };
      const sb = sa && sliding(e) ? signed(b, tb, pb) : null;
      const dt = a.launchRoot - b.launchRoot;
      if (sa && sb && dt > 1e-9) {
        const v = sa.fN.pos.slice(2).map((x, k) => (x - sb.fN.pos[2 + k]) / dt);
        const tv = [0, 1].slice(0, hid).map((k) => ((p[2 + k] ?? 0) - (pb[2 + k] ?? 0)) / dt);
        drift = {
          vz: v[0], ...(hid > 1 ? { vw: v[1] } : {}), truthZ: tv[0], ...(hid > 1 ? { truthW: tv[1] } : {}),
          errV: Math.hypot(...v.map((x, k) => x - tv[k])), plane: (fa.depth - fb.depth) / dt, planeTrue: (depOf(p) - depOf(pb)) / dt,
        };
      }
    }
    let track: TriResult["track"] = null;
    if (traveling(e)) {
      const dtE = fa.t0 - fb.t0, dtT = a.launchRoot - b.launchRoot;
      if (dtE > 1e-9 && dtT > 1e-9) {
        const v = [(fa.x - fb.x) / dtE, (fa.y - fb.y) / dtE], tv = [(p[0] - pb[0]) / dtT, (p[1] - pb[1]) / dtT];
        track = { vx: v[0], vy: v[1], truthX: tv[0], truthY: tv[1], errV: Math.hypot(v[0] - tv[0], v[1] - tv[1]) };
      }
    }
    const dRoot = fa.t0 - fb.t0, dLocal = a.launchLocal - b.launchLocal;
    value = {
      emitter: e.id, sites, k: a.k, fix: fa, truth,
      errPos: Math.hypot(fa.x - truth.x, fa.y - truth.y), errDepth: Math.abs(fa.depth - truth.depth), errT0: Math.abs(fa.t0 - truth.t0),
      rateEst: dRoot > 1e-9 ? dLocal / dRoot : NaN, rateTrue: lab.tree.rateToRoot(dom, (a.launchRoot + b.launchRoot) / 2),
      verdict: fa.converged && fb.converged && Math.max(fa.residual, fb.residual, lift?.residual ?? 0) <= TRI_FLAT ? "flat" : "warped",
      lift, drift, track,
      ...(bentOn ? { bent: { sites: bentSites, of: sites.length } } : {}),
    };
  }
  lab.tri = { key, value };
  return value;
}

// ---------- Doppler (a source that travels) ----------
export interface Doppler {
  emitter: string;
  /** the newer pulse of the pair */
  k: number;
  /** gap the probe hears between two consecutive pulses / gap at which they left (negative: heard in reverse order) */
  ratio: number;
  /** heard frequency / true frequency (1 / ratio; null when the pair is heard in reverse or at once) */
  pitch: number | null;
  /** a later pulse reaches the probe before an earlier one */
  boom: boolean;
  /** the source's speed over the local signal speed where the newer pulse left */
  speed: number;
  /** Mach cone half-angle in radians when the source outruns its signal */
  mach: number | null;
}

/** What the probe hears of a travelling source: the period ratio of its two newest heard pulses, the pitch, and whether it booms. */
export function dopplerOf(lab: Lab, emitterId?: string): Doppler | null {
  const id = emitterId ?? (lab.sel?.kind === "emitter" ? lab.sel.id : undefined);
  const e = lab.spec.emitters.find((x) => x.id === id);
  if (!e || !traveling(e)) return null;
  const ems = emissionsUpTo(lab, lab.t, 20).filter((m) => m.emitter === e.id && m.k < FB_BASE).sort((a, b) => b.k - a.k);
  const park = parkTime(lab.spec, e);
  // the newest heard pair that left while the source was still moving; a parked source reads x1.00 only when nothing else is heard
  for (const parked of [false, true]) for (let i = 0; i + 1 < ems.length; i++) {
    const a = ems[i], b = ems[i + 1];
    if (b.k !== a.k - 1 || (!parked && a.launchLocal > park)) continue;
    const ta = arrivalAt(lab, a), tb = arrivalAt(lab, b), dl = a.launchRoot - b.launchRoot;
    if (ta > lab.t || tb > lab.t || dl <= 1e-9) continue;
    const ratio = (ta - tb) / dl;
    const c = lab.tree.speedAt(lab.tree.toRootPos(e.domain, a.pos), a.launchRoot);
    const speed = moveSpeed(lab, e, a.launchRoot) / c;
    return { emitter: e.id, k: a.k, ratio, pitch: ratio > 1e-6 ? 1 / ratio : null, boom: ratio < -1e-9, speed, mach: speed > 1 + 1e-9 && a.launchLocal <= park ? Math.asin(1 / speed) : null };
  }
  return null;
}

/** The fastest a source ever travels (root length per root second), sampled on the Court's 20 s grid while it is still moving. */
export function fastestMover(lab: Lab): { id: string; v: number } | null {
  let best: { id: string; v: number } | null = null;
  for (const e of lab.spec.emitters) {
    if (!traveling(e)) continue;
    const park = parkTime(lab.spec, e);
    for (let t = 0; t <= 240; t += 20) {
      if (lab.tree.toLocalTime(e.domain, t) > park) break;
      const v = moveSpeed(lab, e, t);
      if (!best || v > best.v) best = { id: e.id, v };
    }
  }
  return best;
}
