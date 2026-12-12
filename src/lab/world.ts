import { StrataTree } from "../core/strata/index.js";
import { LAWFUL, cloneLaws, isLawful, parseLaws, validateLaws } from "../core/laws/index.js";
import { postLaws, validateEpochList } from "../core/laws/index.js";
import { arriveAtPoint, arriveSpans, frontShift, validateArrives } from "../core/laws/index.js";
import type { ArriveDef, EpochDef, Laws } from "../core/laws/index.js";
export type { ArriveDef, EpochDef } from "../core/laws/index.js";

export interface DomainDef {
  id: string;
  parent: string;
  origin: [number, number];
  scale: number;
  extent: number;
  echoSpeed: number;
  rate: number;
  /** null = no shear; otherwise rate multiplier at the centre (rises linearly to 1 at the rim) */
  shearMin: number | null;
  /** [parentTime, rate] clock-drift events, ascending */
  changes: [number, number][];
}

export interface EmitterDef {
  id: string;
  domain: string;
  /** position in the emitter's own domain coordinates */
  pos: [number, number];
  /** period in the emitter's own local time */
  period: number;
  phase: number;
  hue: number;
  /** Relay: instead of its own clock it re-emits (after `delay` of its own local time) each pulse it hears from `from`. */
  relay?: { from: string; delay: number };
  /**
   * Feedback tap: whatever this emitter does, it ALSO re-emits every pulse it hears from `from` (any emitter,
   * itself included) after `delay` of its own local time, amplitude x `gain`. Taps may form cycles.
   */
  fb?: { from: string; delay: number; gain: number };
  /**
   * Arithmetic beacon: instead of a metronome, pulse k launches at phase + zeta x gamma_k (gamma_k = the k-th
   * non-trivial zero of the Riemann zeta function, 14.13, 21.02, 25.01, ...). Free-running emitters only.
   */
  zeta?: number;
  /** Height off the plane in the hidden third dimension (domain-local units). Only meaningful when the world is bulk. */
  z?: number;
  /** Position along the SECOND hidden axis (a 4-dimensional world). Only meaningful when the world is bulk2. */
  w?: number;
  /** Slide along the hidden axes (domain-local length per local second, from the position above at local time 0). Bulk worlds, free emitters only. */
  vz?: number;
  vw?: number;
  /**
   * Travel through the PLANE (domain-local length per local second, from `pos` at local time 0, in a straight line).
   * Free emitters only; the source parks where its line meets the edge of its box (`moveBox`).
   */
  vx?: number;
  vy?: number;
}

/** A suppressed pulse: emitter's k-th pulse never happens (and nothing it would have caused does). */
export interface Cut { emitter: string; k: number }

export interface WorldSpec {
  v: 1;
  rootSpeed: number;
  domains: DomainDef[];
  emitters: EmitterDef[];
  /** The rules this world runs under. Absent = LAWFUL (older links). */
  laws?: Laws;
  /** Pulses removed from history (causal interventions). Absent = none. */
  cuts?: Cut[];
  /** A 3-dimensional world whose plane the picture is a slice of: emitters/probe may sit off it. Absent = flat. */
  bulk?: boolean;
  /** A 4-dimensional world: a second hidden axis on top of `bulk`. Absent = at most one hidden axis. */
  bulk2?: boolean;
  /** A regime change at one root time: the flux-side laws switch (see core/laws/epoch.ts). Absent = the laws never change. */
  epoch?: EpochDef;
  /** Further law changes after `epoch`, in time order (each at least EPOCH_GAP later, no fronts). Absent = the world has at most one change. */
  later?: EpochDef[];
  /** One change of the ARRIVAL-side laws (TIME / MEDIUM / LIMIT) at a root time (see core/laws/arrive.ts). Absent = they never change. */
  arrive?: ArriveDef;
  /** Further arrival-side edits after `arrive`, in time order (each undone before the next strikes, at least ARRIVE_GAP apart). Absent = at most one edit. */
  arriveLater?: ArriveDef[];
}

/** Number of hidden axes (0, 1 or 2): the world has 2 + this many dimensions. */
export const hiddenAxes = (spec: { bulk?: boolean; bulk2?: boolean }): number => (spec.bulk ? 1 : 0) + (spec.bulk && spec.bulk2 ? 1 : 0);

export const lawsOf = (spec: WorldSpec): Laws => spec.laws ?? LAWFUL;

/** Fastest hidden slide (domain-local length per local second); a slide may still outrun the signal, and the array will say so. */
export const SLIDE_MAX = 3;
/** A sliding source parks at this hidden depth (the brane edge). */
export const DEPTH_CAP = 200;
/** Fastest in-plane travel (domain-local length per local second): twice the default signal speed, so a source can outrun its own echoes. */
export const MOVE_MAX = 12;
/**
 * The box a travelling source stays in, in its domain's own coordinates: the arena for the root, the square inscribed in
 * the domain's disc otherwise. A source that reaches the edge parks there.
 */
export function moveBox(spec: WorldSpec, domain: string): { cx: number; cy: number; h: number } {
  const d = domain === "root" ? undefined : spec.domains.find((q) => q.id === domain);
  return d ? { cx: 0, cy: 0, h: (d.extent * d.scale) / Math.SQRT2 } : { cx: 50, cy: 50, h: 50 };
}

export const LIMITS = { domains: 24, emitters: 24, changes: 8, cuts: 24, fbDelay: 30, fbGain: 4, zetaMin: 0.2, zetaMax: 5 };

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const pair = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && fin(x[0]) && fin(x[1]);

/** Human-readable problems; empty array = valid. Parents must precede children. */
export function validate(spec: WorldSpec): string[] {
  const errs: string[] = [];
  if (spec.v !== 1) errs.push("unsupported version");
  if (!fin(spec.rootSpeed) || spec.rootSpeed <= 0) errs.push("rootSpeed must be > 0");
  if (spec.domains.length > LIMITS.domains) errs.push("too many domains");
  if (spec.emitters.length > LIMITS.emitters) errs.push("too many emitters");
  if (spec.laws) errs.push(...validateLaws(spec.laws));
  if (spec.later !== undefined && (!Array.isArray(spec.later) || spec.epoch === undefined)) errs.push("later law changes need a first epoch");
  else if (spec.epoch !== undefined) {
    const eps = [spec.epoch, ...(spec.later ?? [])]; // not epochsOf: a malformed (null) first change must still be reported
    const ee = validateEpochList(eps);
    errs.push(...ee);
    if (ee.length === 0) for (const ep of eps) errs.push(...validateLaws(postLaws(lawsOf(spec), ep)).map((m) => `epoch: ${m}`));
  }
  if (spec.arriveLater !== undefined && (!Array.isArray(spec.arriveLater) || spec.arrive === undefined)) errs.push("later arrival edits need a first one");
  else if (spec.arrive !== undefined) errs.push(...validateArrives([spec.arrive, ...(spec.arriveLater ?? [])], lawsOf(spec)));
  const ids = new Set<string>(["root"]);
  for (const d of spec.domains) {
    if (!d.id || ids.has(d.id)) errs.push(`bad/duplicate domain id ${d.id}`);
    if (!ids.has(d.parent)) errs.push(`domain ${d.id}: unknown or later parent ${d.parent}`);
    if (!pair(d.origin)) errs.push(`domain ${d.id}: bad origin`);
    for (const [k, v] of [["scale", d.scale], ["extent", d.extent], ["echoSpeed", d.echoSpeed], ["rate", d.rate]] as const) {
      if (!fin(v) || v <= 0) errs.push(`domain ${d.id}: ${k} must be > 0`);
    }
    if (d.shearMin !== null && (!fin(d.shearMin) || d.shearMin <= 0 || d.shearMin > 1)) errs.push(`domain ${d.id}: shearMin in (0,1]`);
    if (d.changes.length > LIMITS.changes) errs.push(`domain ${d.id}: too many clock changes`);
    let prev = -Infinity;
    for (const c of d.changes) {
      if (!pair(c) || c[0] < prev || c[1] <= 0) errs.push(`domain ${d.id}: bad clock change`);
      else prev = c[0];
    }
    ids.add(d.id);
  }
  const eids = new Set<string>();
  for (const e of spec.emitters) {
    if (!e.id || eids.has(e.id)) errs.push(`bad/duplicate emitter id ${e.id}`);
    eids.add(e.id);
    if (!ids.has(e.domain)) errs.push(`emitter ${e.id}: unknown domain ${e.domain}`);
    if (!pair(e.pos)) errs.push(`emitter ${e.id}: bad pos`);
    if (!fin(e.period) || e.period <= 0) errs.push(`emitter ${e.id}: period must be > 0`);
    if (!fin(e.phase) || e.phase < 0) errs.push(`emitter ${e.id}: phase must be >= 0`);
    if (!fin(e.hue)) errs.push(`emitter ${e.id}: bad hue`);
    if (e.z !== undefined && (!fin(e.z) || Math.abs(e.z) > 200 || (!spec.bulk && e.z !== 0))) errs.push(`emitter ${e.id}: bad depth`);
    if (e.w !== undefined && (!fin(e.w) || Math.abs(e.w) > 200 || (!spec.bulk2 && e.w !== 0))) errs.push(`emitter ${e.id}: bad second depth`);
    for (const [k, v, on] of [["vz", e.vz, spec.bulk], ["vw", e.vw, spec.bulk2]] as const) {
      if (v === undefined) continue;
      if (!fin(v) || Math.abs(v) > SLIDE_MAX || v === 0 || !on) errs.push(`emitter ${e.id}: bad slide ${k}`);
      else if (e.relay || e.fb || spec.emitters.some((o) => o.fb?.from === e.id)) errs.push(`emitter ${e.id}: relays and loops cannot slide`);
    }
  }
  for (const e of spec.emitters) {
    if (e.vx === undefined && e.vy === undefined) continue;
    const vx = e.vx ?? 0, vy = e.vy ?? 0;
    if ((e.vx !== undefined && (!fin(e.vx) || e.vx === 0)) || (e.vy !== undefined && (!fin(e.vy) || e.vy === 0)) || !fin(vx) || !fin(vy) || Math.hypot(vx, vy) > MOVE_MAX + 1e-9) errs.push(`emitter ${e.id}: bad travel`);
    else if (e.relay || e.fb || spec.emitters.some((o) => o.fb?.from === e.id)) errs.push(`emitter ${e.id}: relays and loops cannot travel`);
  }
  if (spec.bulk !== undefined && spec.bulk !== true) errs.push("bulk must be true or absent");
  if (spec.bulk2 !== undefined && spec.bulk2 !== true) errs.push("bulk2 must be true or absent");
  if (spec.bulk2 && !spec.bulk) errs.push("bulk2 needs bulk");
  const byId = new Map(spec.emitters.map((e) => [e.id, e]));
  for (const e of spec.emitters) {
    if (e.relay === undefined) continue;
    const r = e.relay;
    if (!r || typeof r !== "object" || typeof r.from !== "string" || !fin(r.delay) || r.delay < 0) {
      errs.push(`emitter ${e.id}: bad relay`);
      continue;
    }
    if (!byId.has(r.from)) { errs.push(`emitter ${e.id}: relay source ${r.from} unknown`); continue; }
    let x: EmitterDef | undefined = e, n = 0;
    while (x && x.relay && n++ <= spec.emitters.length) x = byId.get(x.relay.from);
    if (n > spec.emitters.length) errs.push(`emitter ${e.id}: relay cycle`);
  }
  for (const e of spec.emitters) {
    if (e.zeta === undefined) continue;
    if (!fin(e.zeta) || e.zeta < LIMITS.zetaMin || e.zeta > LIMITS.zetaMax) errs.push(`emitter ${e.id}: bad zeta scale`);
    else if (e.relay) errs.push(`emitter ${e.id}: a relay follows its source, it cannot keep zeta time`);
  }
  for (const e of spec.emitters) {
    if (e.fb === undefined) continue;
    const f = e.fb;
    if (!f || typeof f !== "object" || typeof f.from !== "string" || !fin(f.delay) || f.delay < 0 || f.delay > LIMITS.fbDelay
      || !fin(f.gain) || f.gain <= 0 || f.gain > LIMITS.fbGain) errs.push(`emitter ${e.id}: bad feedback`);
    else if (!byId.has(f.from)) errs.push(`emitter ${e.id}: feedback source ${f.from} unknown`);
  }
  if (spec.cuts !== undefined) {
    if (!Array.isArray(spec.cuts) || spec.cuts.length > LIMITS.cuts) errs.push("bad or too many cuts");
    else for (const c of spec.cuts) {
      if (!c || !byId.has(c.emitter) || !Number.isInteger(c.k) || c.k < 1) errs.push("bad cut");
    }
  }
  return errs;
}

/** Build the strata under the world's laws: same data, different physics. */
export function buildTree(spec: WorldSpec): StrataTree {
  const laws = lawsOf(spec);
  const hid = hiddenAxes(spec), pad = Array.from({ length: hid }, () => 0);
  const t = new StrataTree(2 + hid, spec.rootSpeed);
  const edits = arrivesOf(spec);
  const spans = arriveSpans(laws, edits);
  const time0 = laws.time, med0 = laws.medium;
  // a world whose medium never changes keeps the v1.55 construction exactly; a medium change is a GATE on the tree
  const gated = spans.some((sp) => sp.regime.medium !== med0);
  const timeMoves = spans.some((sp) => sp.regime.time !== time0);
  const globalTime = time0 === "global", uniform = !gated && med0 === "uniform";
  for (const d of spec.domains) {
    const radLocal = d.extent * d.scale;
    const sm = uniform ? null : d.shearMin;
    // uniform medium: pick the local echo speed that makes the ROOT speed equal rootSpeed everywhere
    const rplChild = t.get(d.parent).rootPerLocal / d.scale;
    t.add({
      id: d.id, parent: d.parent, origin: hid > 0 ? [d.origin[0], d.origin[1], ...pad] : d.origin, scale: d.scale, extent: d.extent,
      echoSpeed: uniform ? spec.rootSpeed / rplChild : d.echoSpeed, rate: globalTime ? 1 : d.rate,
      shear: sm === null ? undefined : (p) => sm + (1 - sm) * Math.min(1, Math.hypot(...p) / radLocal),
    });
  }
  if (gated) {
    const uni = spans.map((sp) => ({ from: sp.from, u: sp.regime.medium === "uniform" }));
    // a front delays the medium switch by the distance from its origin: at point p the regime is that of the RETARDED time tr - d/v
    const fr = edits.length === 1 && edits[0].front ? edits[0] : null;
    t.uniformAt = (tr, p) => { const x = fr && p ? tr - frontShift(fr, p) : tr; let u = uni[0].u; for (const q of uni) if (x >= q.from) u = q.u; return u; };
  }
  if (timeMoves) {
    // each clock regime is a stretch of root time; in PARENT time it is [toLocalTime(parent, from), toLocalTime(parent, to)).
    // Parents precede children, so the parent's clock is final. Within a local stretch the drift schedule (a function of
    // parent time) runs; within a global stretch the rate is 1 and the schedule only waits (it resumes at the rate then in force).
    for (const d of spec.domains) {
      const sched = (pt: number): number => { let r = d.rate; for (const [tm, rt] of d.changes) if (tm <= pt) r = rt; return r; };
      // a clock domain is one clock: with a front its TIME switches when the front reaches the domain's centre
      const dSpans = edits[0]?.front ? arriveSpans(laws, arriveAtPoint(edits, t.get(d.id).centerRoot)) : spans;
      for (let k = 0; k < dSpans.length; k++) {
        const sp = dSpans[k], local = sp.regime.time === "local";
        const pFrom = t.toLocalTime(d.parent, sp.from), pTo = sp.to === Infinity ? Infinity : t.toLocalTime(d.parent, sp.to);
        if (k > 0) t.setRate(d.id, pFrom, local ? sched(pFrom) : 1);
        if (local) for (const [tm, rt] of d.changes) if ((k === 0 ? tm >= pFrom : tm > pFrom) && tm < pTo) t.setRate(d.id, tm, rt);
      }
    }
  } else if (time0 !== "global") for (const d of spec.domains) for (const [tm, rt] of d.changes) t.setRate(d.id, tm, rt);
  return t;
}

/** Ids of domains that are shear wells (information noise lives there). */
export const wellIds = (spec: WorldSpec): Set<string> => new Set(spec.domains.filter((d) => d.shearMin !== null).map((d) => d.id));

export function defaultWorld(): WorldSpec {
  return {
    v: 1, rootSpeed: 6,
    domains: [
      { id: "d1", parent: "root", origin: [30, 58], scale: 1, extent: 18, echoSpeed: 6, rate: 3, shearMin: null, changes: [[30, 1.5]] },
      { id: "d2", parent: "root", origin: [72, 34], scale: 1, extent: 15, echoSpeed: 6, rate: 1, shearMin: 0.2, changes: [] },
    ],
    emitters: [
      { id: "e1", domain: "root", pos: [12, 12], period: 4, phase: 0, hue: 190 },
      { id: "e2", domain: "d1", pos: [-6, 8], period: 12, phase: 2, hue: 40 },
      { id: "e3", domain: "d2", pos: [5, -4], period: 4.4, phase: 0.6, hue: 300 },
      { id: "e4", domain: "root", pos: [88, 88], period: 5.2, phase: 1.2, hue: 130 },
    ],
  };
}

/** Untrusted epoch -> a clean EpochDef (only known flux-side fields are kept); a malformed one stays malformed so validate() rejects it. */
function parseEpoch(raw: unknown): EpochDef | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Partial<EpochDef> & { post?: Partial<EpochDef["post"]> };
  const p = e.post;
  const fr = e.front === undefined ? {} : { front: e.front && typeof e.front === "object" ? { x: (e.front as { x: number }).x, y: (e.front as { y: number }).y, speed: (e.front as { speed: number }).speed } : (e.front as never) };
  if (!p || typeof p !== "object") return { t: e.t as number, join: e.join as EpochDef["join"], post: undefined as never, ...fr };
  return {
    t: e.t as number, join: e.join as EpochDef["join"], ...fr,
    post: {
      dim: p.dim as number, loss: p.loss as number, noise: p.noise as number, gauss: p.gauss as EpochDef["post"]["gauss"],
      ...(p.spread === undefined ? {} : { spread: p.spread }),
      ...(p.lossPow === undefined ? {} : { lossPow: p.lossPow }),
      ...(p.noisePow === undefined ? {} : { noisePow: p.noisePow }),
    },
  };
}

/** Untrusted arrive -> a clean ArriveDef (known fields only); a malformed one stays malformed so validate() rejects it. */
function parseArrive(raw: unknown): ArriveDef | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as ArriveDef;
  return {
    ...(a.name === undefined ? {} : { name: a.name }),
    t: a.t,
    ...(a.until === undefined ? {} : { until: a.until }),
    ...(a.time === undefined ? {} : { time: a.time }),
    ...(a.medium === undefined ? {} : { medium: a.medium }),
    ...(a.limit === undefined ? {} : { limit: a.limit }),
    ...(a.front === undefined ? {} : { front: a.front && typeof a.front === "object" ? { x: a.front.x, y: a.front.y, speed: a.front.speed } : a.front }),
  };
}

/** Every arrival-side edit of the world, first one first (empty = the arrival laws never change). */
export const arrivesOf = (spec: WorldSpec): ArriveDef[] => (spec.arrive ? [spec.arrive, ...(spec.arriveLater ?? [])] : []);

/** One ordered timeline of every edit of reality: flux-side law changes (epochs) and arrival-side edits, by strike time. */
export interface RealityEdit { kind: "flux" | "arrival"; t: number; until?: number; label: string }
export function timelineOf(spec: WorldSpec): RealityEdit[] {
  const out: RealityEdit[] = [
    ...epochsOf(spec).map((ep) => ({ kind: "flux" as const, t: ep.t, label: `D${ep.post.dim}` })),
    ...arrivesOf(spec).map((a) => ({ kind: "arrival" as const, t: a.t, ...(a.until !== undefined ? { until: a.until } : {}), label: a.name ?? "ARR" })),
  ];
  return out.sort((x, y) => x.t - y.t);
}

/** Every law change of the world, first one first (empty = the laws never change). */
export const epochsOf = (spec: WorldSpec): EpochDef[] => (spec.epoch ? [spec.epoch, ...(spec.later ?? [])] : []);

/** The lawbooks in force, in order: the base laws, then the laws after each change. */
export const regimesOf = (spec: WorldSpec): Laws[] => [lawsOf(spec), ...epochsOf(spec).map((ep) => postLaws(lawsOf(spec), ep))];

/** The laws that rule after the LAST change (the base laws if the world has none). */
export const lawsAfter = (spec: WorldSpec): Laws => { const r = regimesOf(spec); return r[r.length - 1]; };

/** Strict structural parse + validate; null on any problem. */
export function parseWorld(raw: unknown): WorldSpec | null {
  try {
    const j = (typeof raw === "string" ? JSON.parse(raw) : raw) as Partial<WorldSpec> | null;
    if (!j || typeof j !== "object" || !Array.isArray(j.domains) || !Array.isArray(j.emitters)) return null;
    const laws = parseLaws(j.laws);
    if (!laws) return null;
    const spec: WorldSpec = {
      v: j.v as 1, rootSpeed: j.rootSpeed as number,
      domains: j.domains.map((d) => ({
        id: String(d.id), parent: String(d.parent), origin: d.origin, scale: d.scale, extent: d.extent,
        echoSpeed: d.echoSpeed, rate: d.rate, shearMin: d.shearMin === undefined ? null : d.shearMin,
        changes: Array.isArray(d.changes) ? d.changes : [],
      })),
      emitters: j.emitters.map((e) => ({
        id: String(e.id), domain: String(e.domain), pos: e.pos, period: e.period, phase: e.phase, hue: e.hue,
        ...(e.z === undefined ? {} : { z: e.z }),
        ...(e.w === undefined ? {} : { w: e.w }),
        ...(e.vz === undefined ? {} : { vz: e.vz }),
        ...(e.vw === undefined ? {} : { vw: e.vw }),
        ...(e.vx === undefined ? {} : { vx: e.vx }),
        ...(e.vy === undefined ? {} : { vy: e.vy }),
        ...(e.zeta === undefined ? {} : { zeta: e.zeta }),
        ...(e.fb === undefined ? {} : { fb: e.fb && typeof e.fb === "object" ? { from: String((e.fb as { from: unknown }).from), delay: (e.fb as { delay: number }).delay, gain: (e.fb as { gain: number }).gain } : (e.fb as never) }),
        ...(e.relay === undefined ? {} : { relay: e.relay && typeof e.relay === "object" ? { from: String((e.relay as { from: unknown }).from), delay: (e.relay as { delay: number }).delay } : (e.relay as never) }),
      })),
      ...(isLawful(laws) ? {} : { laws }),
      ...(j.bulk === undefined ? {} : { bulk: j.bulk as true }),
      ...(j.bulk2 === undefined ? {} : { bulk2: j.bulk2 as true }),
      ...(j.epoch === undefined ? {} : { epoch: parseEpoch(j.epoch) as EpochDef }),
      ...(j.later === undefined ? {} : { later: (Array.isArray(j.later) ? j.later.map((x) => parseEpoch(x) as EpochDef) : (j.later as never)) }),
      ...(j.arrive === undefined ? {} : { arrive: parseArrive(j.arrive) as ArriveDef }),
      ...(j.arriveLater === undefined ? {} : { arriveLater: (Array.isArray(j.arriveLater) ? j.arriveLater.map((x) => parseArrive(x) as ArriveDef) : (j.arriveLater as never)) }),
      ...(Array.isArray(j.cuts) && j.cuts.length > 0 ? { cuts: j.cuts.map((c) => ({ emitter: String(c?.emitter), k: c?.k as number })) } : {}),
    };
    if (validate(spec).length > 0) return null;
    buildTree(spec);
    return spec;
  } catch {
    return null;
  }
}

// ---- compact link encoding (base64url of UTF-8 JSON) ----
const b64 = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64 = (str: string): Uint8Array => {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};

const r2 = (x: number) => Math.round(x * 1000) / 1000;
const roundPost = (p: EpochDef["post"]): EpochDef["post"] => ({
  dim: p.dim, loss: r2(p.loss), noise: r2(p.noise), gauss: p.gauss,
  ...(p.spread === undefined ? {} : { spread: r2(p.spread) }),
  ...(p.lossPow === undefined ? {} : { lossPow: r2(p.lossPow) }),
  ...(p.noisePow === undefined ? {} : { noisePow: r2(p.noisePow) }),
});

/** The spec with every number rounded for a compact, stable link. */
export function roundWorld(spec: WorldSpec): WorldSpec {
  return {
    v: spec.v, rootSpeed: r2(spec.rootSpeed),
    ...(spec.laws && !isLawful(spec.laws) ? { laws: cloneLaws(spec.laws) } : {}),
    domains: spec.domains.map((d) => ({
      ...d, origin: [r2(d.origin[0]), r2(d.origin[1])], scale: r2(d.scale), extent: r2(d.extent),
      echoSpeed: r2(d.echoSpeed), rate: r2(d.rate), shearMin: d.shearMin === null ? null : r2(d.shearMin),
      changes: d.changes.map(([t, r]) => [r2(t), r2(r)] as [number, number]),
    })),
    emitters: spec.emitters.map((e) => ({
      ...e, pos: [r2(e.pos[0]), r2(e.pos[1])], period: r2(e.period), phase: r2(e.phase), hue: Math.round(e.hue),
      ...(e.relay ? { relay: { from: e.relay.from, delay: r2(e.relay.delay) } } : {}),
      ...(e.z !== undefined ? { z: r2(e.z) } : {}),
      ...(e.vz !== undefined ? { vz: r2(e.vz) } : {}),
      ...(e.vw !== undefined ? { vw: r2(e.vw) } : {}),
      ...(e.vx !== undefined ? { vx: r2(e.vx) } : {}),
      ...(e.vy !== undefined ? { vy: r2(e.vy) } : {}),
      ...(e.w !== undefined ? { w: r2(e.w) } : {}),
      ...(e.zeta !== undefined ? { zeta: r2(e.zeta) } : {}),
      ...(e.fb ? { fb: { from: e.fb.from, delay: r2(e.fb.delay), gain: r2(e.fb.gain) } } : {}),
    })),
    ...(spec.epoch ? { epoch: { t: r2(spec.epoch.t), join: spec.epoch.join, post: roundPost(spec.epoch.post), ...(spec.epoch.front ? { front: { x: r2(spec.epoch.front.x), y: r2(spec.epoch.front.y), speed: r2(spec.epoch.front.speed) } } : {}) } } : {}),
    ...(spec.epoch && spec.later && spec.later.length > 0 ? { later: spec.later.map((ep) => ({ t: r2(ep.t), join: ep.join, post: roundPost(ep.post) })) } : {}),
    ...(spec.arrive ? { arrive: roundArrive(spec.arrive) } : {}),
    ...(spec.arrive && spec.arriveLater && spec.arriveLater.length > 0 ? { arriveLater: spec.arriveLater.map(roundArrive) } : {}),
    ...(spec.bulk ? { bulk: true as const } : {}),
    ...(spec.bulk && spec.bulk2 ? { bulk2: true as const } : {}),
    ...(spec.cuts && spec.cuts.length > 0 ? { cuts: spec.cuts.map((c) => ({ emitter: c.emitter, k: c.k })) } : {}),
  };
}

const roundArrive = (a: ArriveDef): ArriveDef => ({
  ...(a.name !== undefined ? { name: a.name } : {}), t: r2(a.t),
  ...(a.until !== undefined ? { until: r2(a.until) } : {}), ...(a.time !== undefined ? { time: a.time } : {}), ...(a.medium !== undefined ? { medium: a.medium } : {}),
  ...(a.limit !== undefined ? { limit: a.limit === null ? null : r2(a.limit) } : {}),
  ...(a.front !== undefined ? { front: { x: r2(a.front.x), y: r2(a.front.y), speed: r2(a.front.speed) } } : {}),
});

export function encodeWorld(spec: WorldSpec): string {
  return b64(new TextEncoder().encode(JSON.stringify(roundWorld(spec))));
}

/** Any JSON value <-> base64url (shared by world and trial links). */
export const packJson = (o: unknown): string => b64(new TextEncoder().encode(JSON.stringify(o)));
export function unpackJson(s: string): unknown {
  try { return JSON.parse(new TextDecoder().decode(unb64(s))); } catch { return undefined; }
}

export function decodeWorld(s: string): WorldSpec | null {
  try {
    return parseWorld(new TextDecoder().decode(unb64(s)));
  } catch {
    return null;
  }
}
