/**
 * THE EFFECTS LEDGER (v1.74): change the world, then read for every source what the probe receives differently,
 * when it first learns that, and which edit did it. Reality A is the pinned world, B the changed one. A cause is
 * claimed only after it is tested: the edit is undone in a copy of B and the source's record is compared with A again.
 */
import { TMAX, arrivalAt, auditPulse, emissionsUpTo, emitterPos, bentLeg, BOX_MAX, BOX_MIN, BENT_N, fieldOf, isBent, launchOf, newLab, probeSite, routeOf, strikesOf } from "./lab.js";
import type { Emission, Lab, Strike } from "./lab.js";
import { FORK_DT, FORK_REL, observer } from "./fork.js";
import { arrivesOf, buildTree, epochsOf, lawsOf, regimesOf, validate } from "./world.js";
import type { DomainDef, EmitterDef, WorldSpec } from "./world.js";
import { isLawful } from "../core/laws/index.js";
import type { Laws } from "../core/laws/index.js";
import { fermatField, march } from "../core/strata/index.js";
import type { Segment, Vec } from "../core/strata/index.js";

// ---------- the edits that separate two worlds ----------
export type PartKind = "domain" | "emitter" | "law" | "cut" | "epoch" | "arrive" | "dims" | "speed";
export interface Part { kind: PartKind; id: string }
/** One change that can be undone on its own (things that cannot exist without each other are one edit). */
export interface Edit { id: string; label: string; parts: Part[] }

const LAW_NAME: Record<string, string> = { time: "TIME", medium: "MEDIUM", dim: "DIM", loss: "LOSS", noise: "NOISE", gauss: "GAUSS", spread: "SPREAD", lossPow: "ABSORB", limit: "LIMIT", noisePow: "FADE", path: "PATH" };
const num = (x: number): string => String(+x.toFixed(2));
const json = (x: unknown): string => JSON.stringify(x, (_, v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1))) : v) ?? "";
const same = (x: unknown, y: unknown): boolean => json(x) === json(y);
const lawMap = (s: WorldSpec): Record<string, unknown> => lawsOf(s) as unknown as Record<string, unknown>;
const lawText = (k: string, v: unknown): string =>
  v === undefined ? (k === "limit" ? "OFF" : "AUTO") : typeof v === "number" ? (k === "limit" ? `×${v}` : String(v)) : String(v).toUpperCase();
const cutsOf = (s: WorldSpec): string[] => (s.cuts ?? []).map((c) => `${c.emitter}|${c.k}`);

function domainLabel(a: DomainDef | undefined, b: DomainDef | undefined): string {
  if (!a && b) return `new ${b.shearMin !== null ? "well" : b.rate > 1 ? "fast region" : "region"} ${b.id}`;
  if (a && !b) return `${a.id} removed`;
  const p = a as DomainDef, q = b as DomainDef, out: string[] = [];
  if (p.rate !== q.rate) out.push(`clock ×${num(p.rate)} → ×${num(q.rate)}`);
  if (!same(p.changes, q.changes)) out.push("clock drift");
  if (p.extent !== q.extent) out.push(`size ${num(p.extent)} → ${num(q.extent)}`);
  if (!same(p.origin, q.origin)) out.push("moved");
  if (p.echoSpeed !== q.echoSpeed) out.push(`signal ${num(p.echoSpeed)} → ${num(q.echoSpeed)}`);
  if (p.shearMin !== q.shearMin) out.push("shear");
  return `${q.id} ${out.join(", ") || "reshaped"}`;
}

function emitterLabel(a: EmitterDef | undefined, b: EmitterDef | undefined): string {
  if (!a && b) return `new source ${b.id}`;
  if (a && !b) return `source ${a.id} removed`;
  const p = a as EmitterDef, q = b as EmitterDef, out: string[] = [];
  if (!same(p.pos, q.pos)) out.push("moved");
  if (p.period !== q.period) out.push(`period ${num(p.period)} → ${num(q.period)}`);
  if (p.phase !== q.phase) out.push("phase");
  if (p.vx !== q.vx || p.vy !== q.vy) out.push("travel");
  if (p.z !== q.z || p.w !== q.w) out.push("height");
  if (p.vz !== q.vz || p.vw !== q.vw) out.push("slide");
  if (p.zeta !== q.zeta) out.push("beacon clock");
  if (!same(p.relay, q.relay)) out.push("relay");
  if (!same(p.fb, q.fb)) out.push("loop");
  return `${q.id} ${out.join(", ") || "rewired"}`;
}

/** Each mid-run law change in words: when, and which laws it moves. */
function epochWords(s: WorldSpec): string[] {
  const books = regimesOf(s) as unknown as Record<string, unknown>[];
  return epochsOf(s).map((ep, i) => {
    const was = books[i], now = books[i + 1];
    const moved = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((k) => was[k] !== now[k])
      .map((k) => `${LAW_NAME[k] ?? k} ${lawText(k, was[k])}→${lawText(k, now[k])}`);
    if (ep.join === "energy") moved.push("energy join");
    if (ep.front) moved.push(`front ×${num(ep.front.speed)} from ${num(ep.front.x)},${num(ep.front.y)}`);
    return `t ${num(ep.t)} ${moved.join(", ") || "same laws"}`;
  });
}

/** Each mid-run arrival-side edit in words. */
function arriveWords(s: WorldSpec): string[] {
  return arrivesOf(s).map((a) => {
    const moved: string[] = [];
    if (a.time !== undefined) moved.push(`TIME→${a.time.toUpperCase()}`);
    if (a.medium !== undefined) moved.push(`MEDIUM→${a.medium.toUpperCase()}`);
    if (a.limit !== undefined) moved.push(`LIMIT→${a.limit === null ? "OFF" : `×${a.limit}`}`);
    if (a.front) moved.push("as a front");
    return `t ${num(a.t)}${a.until === undefined ? "" : `–${num(a.until)}`} ${moved.join(", ")}`;
  });
}

/** How the schedule of one kind of mid-run change differs between A and B. */
function scheduleLabel(what: string, a: string[], b: string[]): string {
  if (!a.length) return `${what} at ${b.join("; ")}`;
  if (!b.length) return `${what} at ${a.join("; ")} removed`;
  const fresh = b.filter((w) => !a.includes(w)), gone = a.filter((w) => !b.includes(w));
  return fresh.length ? `${what} now ${fresh.join("; ")}${gone.length ? ` (was ${gone.join("; ")})` : ""}`
    : gone.length ? `${what} at ${gone.join("; ")} removed` : `${what} details changed`;
}

export function diffEdits(a: WorldSpec, b: WorldSpec): Edit[] {
  const parts = new Map<string, Part & { label: string }>();
  const add = (kind: PartKind, id: string, label: string): void => { parts.set(`${kind}:${id}`, { kind, id, label }); };
  const byId = <T extends { id: string }>(list: T[]): Map<string, T> => new Map(list.map((x) => [x.id, x]));
  const da = byId(a.domains), db = byId(b.domains), ea = byId(a.emitters), eb = byId(b.emitters);
  for (const id of new Set([...da.keys(), ...db.keys()])) if (!same(da.get(id), db.get(id))) add("domain", id, domainLabel(da.get(id), db.get(id)));
  for (const id of new Set([...ea.keys(), ...eb.keys()])) if (!same(ea.get(id), eb.get(id))) add("emitter", id, emitterLabel(ea.get(id), eb.get(id)));
  const la = lawMap(a), lb = lawMap(b);
  for (const k of new Set([...Object.keys(la), ...Object.keys(lb)])) if (la[k] !== lb[k]) add("law", k, `law ${LAW_NAME[k] ?? k} ${lawText(k, la[k])} → ${lawText(k, lb[k])}`);
  const ca = new Set(cutsOf(a)), cb = new Set(cutsOf(b));
  for (const c of new Set([...ca, ...cb])) if (ca.has(c) !== cb.has(c)) add("cut", c, `${c.replace("|", " pulse ")} ${cb.has(c) ? "cut" : "restored"}`);
  if (!same([a.epoch, a.later ?? []], [b.epoch, b.later ?? []])) add("epoch", "", scheduleLabel("law change", epochWords(a), epochWords(b)));
  if (!same([a.arrive, a.arriveLater ?? []], [b.arrive, b.arriveLater ?? []])) add("arrive", "", scheduleLabel("arrival change", arriveWords(a), arriveWords(b)));
  if (!!a.bulk !== !!b.bulk || !!a.bulk2 !== !!b.bulk2) add("dims", "", "hidden dimensions");
  if (a.rootSpeed !== b.rootSpeed) add("speed", "", `signal speed ${num(a.rootSpeed)} → ${num(b.rootSpeed)}`);

  // union the parts that only exist together: a region with what was built inside it, a source with its relays and cuts
  const up = new Map<string, string>();
  const find = (k: string): string => { let x = k; while (up.has(x)) x = up.get(x) as string; return x; };
  const join = (child: string, parent: string): void => { const c = find(child), p = find(parent); if (c !== p && parts.has(c) && parts.has(p)) up.set(c, p); };
  const born = <T>(x: Map<string, T>, y: Map<string, T>, id: string): boolean => x.has(id) !== y.has(id);
  for (const s of [a, b]) {
    for (const d of s.domains) if (born(da, db, d.parent)) join(`domain:${d.id}`, `domain:${d.parent}`);
    for (const e of s.emitters) {
      if (born(da, db, e.domain)) join(`emitter:${e.id}`, `domain:${e.domain}`);
      for (const from of [e.relay?.from, e.fb?.from]) if (from && from !== e.id && born(ea, eb, from)) join(`emitter:${e.id}`, `emitter:${from}`);
    }
    for (const c of s.cuts ?? []) if (born(ea, eb, c.emitter)) join(`cut:${c.emitter}|${c.k}`, `emitter:${c.emitter}`);
  }
  if (parts.has("dims:")) join("law:dim", "dims:");

  const groups = new Map<string, (Part & { label: string })[]>();
  for (const [key, p] of parts) {
    const head = find(key), g = groups.get(head) ?? [];
    if (key === head) g.unshift(p); else g.push(p);
    groups.set(head, g);
  }
  return [...groups].map(([id, g]) => ({
    id, label: g.length > 1 ? `${g[0].label} (+${g.length - 1} with it)` : g[0].label,
    parts: g.map((p) => ({ kind: p.kind, id: p.id })),
  }));
}

/** Replace (in place), remove or insert the named items of `target` with `source`'s versions, keeping source order. */
function mergeList<T extends { id: string }>(target: T[], source: T[], ids: Set<string>): T[] {
  const out = target.filter((x) => !ids.has(x.id) || source.some((y) => y.id === x.id));
  source.forEach((item, i) => {
    if (!ids.has(item.id)) return;
    const at = out.findIndex((x) => x.id === item.id);
    if (at >= 0) { out[at] = item; return; }
    let after = -1;
    for (let j = i - 1; j >= 0 && after < 0; j--) after = out.findIndex((x) => x.id === source[j].id);
    out.splice(after + 1, 0, item);
  });
  return out;
}

/** A copy of `target` in which the edit's parts read as they do in `source`. null = that world cannot exist. */
export function transplant(target: WorldSpec, source: WorldSpec, edit: Edit): WorldSpec | null {
  const t = JSON.parse(JSON.stringify(target)) as WorldSpec, s = JSON.parse(JSON.stringify(source)) as WorldSpec;
  const ids = (k: PartKind): Set<string> => new Set(edit.parts.filter((p) => p.kind === k).map((p) => p.id));
  t.domains = mergeList(t.domains, s.domains, ids("domain"));
  t.emitters = mergeList(t.emitters, s.emitters, ids("emitter"));
  const put = <K extends "epoch" | "later" | "arrive" | "arriveLater" | "bulk" | "bulk2">(k: K): void => { if (s[k] === undefined) delete t[k]; else t[k] = s[k]; };
  for (const p of edit.parts) {
    if (p.kind === "law") {
      const next: Record<string, unknown> = { ...lawMap(t) }, from = lawMap(s);
      if (from[p.id] === undefined) delete next[p.id]; else next[p.id] = from[p.id];
      if (isLawful(next as unknown as Laws)) delete t.laws; else t.laws = next as unknown as Laws;
    } else if (p.kind === "cut") {
      const keep = (t.cuts ?? []).filter((c) => `${c.emitter}|${c.k}` !== p.id);
      const back = (s.cuts ?? []).find((c) => `${c.emitter}|${c.k}` === p.id);
      if (back) keep.push(back);
      if (keep.length) t.cuts = keep; else delete t.cuts;
    } else if (p.kind === "epoch") { put("epoch"); put("later"); }
    else if (p.kind === "arrive") { put("arrive"); put("arriveLater"); }
    else if (p.kind === "dims") { put("bulk"); put("bulk2"); }
    else if (p.kind === "speed") t.rootSpeed = s.rootSpeed;
  }
  try {
    if (validate(t).length > 0) return null;
    buildTree(t);
    return t;
  } catch { return null; }
}

// ---------- what the probe receives ----------
export interface Pulse { t: number; launch: number; local: number; flux: number; clarity: number }
type Heard = Map<string, Pulse[]>;
/** The emission behind each pulse of a reading (kept aside so records still compare by value). */
const emitted = new WeakMap<Pulse, Emission>();

/** Everything the probe hears from every source through t = TMAX, in arrival order. Yields so a frame can stay short. */
function* read(at: Lab, only?: ReadonlySet<string>): Generator<undefined, Heard> {
  const out: Heard = new Map();
  let n = 0;
  // bent paths cost a field per pulse; once every clock has stopped changing, a fixed source's flight time repeats
  const bent = isBent(at), flights = new Map<string, { time: number; flux: number; clarity: number }>();
  const steady = bent && !at.spec.arrive && !at.spec.epoch
    ? Math.max(0, ...at.spec.domains.flatMap((d) => d.changes.map(([t]) => at.tree.toRootTime(d.parent, t)))) : Infinity;
  for (const em of emissionsUpTo(at, TMAX, 1e4)) {
    if (only && !only.has(em.emitter)) continue;
    if (++n % 8 === 0) yield;
    // a repeated flight takes the same route, so its time and its losses carry over
    const from = `${em.emitter}|${em.pos.join(",")}`;
    const known = bent && em.launchRoot >= steady ? flights.get(from) : undefined;
    if (known) at.bent.set(`${em.emitter}|${em.k}`, em.launchRoot + known.time);
    else if (bent && !at.fields.has(`${em.emitter}|${em.k}`)) { yield; fieldOf(at, em, true); }
    const t = arrivalAt(at, em), e = at.spec.emitters.find((x) => x.id === em.emitter);
    if (!e || (t > TMAX && !bent)) continue;
    let flux: number, clarity: number;
    if (known) ({ flux, clarity } = known);
    else {
      const a = auditPulse(at, e, em);
      flux = a.intensity; clarity = a.fidelity;
      if (bent && em.launchRoot >= steady) flights.set(from, { time: t - em.launchRoot, flux, clarity });
    }
    if (t > TMAX) continue;
    const list = out.get(e.id) ?? [];
    const pulse: Pulse = { t, launch: em.launchRoot, local: em.launchLocal, flux: flux * (em.amp ?? 1), clarity };
    emitted.set(pulse, em);
    list.push(pulse);
    out.set(e.id, list);
  }
  for (const list of out.values()) list.sort((x, y) => x.t - y.t || x.launch - y.launch);
  return out;
}

export type Channel = "arrival" | "strength" | "clarity";
export interface Change {
  /** first time the probe's record of this source differs */
  t: number;
  /** what each reality delivered at that first difference (null = nothing) */
  a: Pulse | null;
  b: Pulse | null;
  /** first time each kind of difference shows */
  channels: Partial<Record<Channel, number>>;
  /** the pulses leave at other times / spend another time in flight */
  fired: boolean;
  flight: boolean;
}

const apart = (x: number, y: number): boolean => Math.abs(x - y) > FORK_REL * Math.max(Math.abs(x), Math.abs(y));

/** How one source's two records differ through TMAX, or null if the probe cannot tell them apart. */
export function compare(x: readonly Pulse[] = [], y: readonly Pulse[] = []): Change | null {
  let out: Change | null = null;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] ?? null, q = y[i] ?? null;
    if (p && q) {
      const kinds: Channel[] = [];
      if (Math.abs(p.t - q.t) > FORK_DT) kinds.push("arrival");
      if (apart(p.flux, q.flux)) kinds.push("strength");
      if (apart(p.clarity, q.clarity)) kinds.push("clarity");
      if (!kinds.length) continue;
      const t = Math.min(p.t, q.t);
      out ??= { t, a: p, b: q, channels: {}, fired: false, flight: false };
      for (const k of kinds) out.channels[k] ??= t;
      out.fired ||= Math.abs(p.launch - q.launch) > FORK_DT;
      out.flight ||= Math.abs(p.t - p.launch - (q.t - q.launch)) > FORK_DT;
    } else {
      const only = (p ?? q) as Pulse;
      // right at the horizon the partner may simply not have arrived yet
      if (only.t <= TMAX - FORK_DT) out ??= { t: only.t, a: p, b: q, channels: {}, fired: false, flight: false };
      break;
    }
  }
  return out;
}

// ---------- the order the probe hears things in ----------
/** One heard pulse: which source, which of its pulses, when it left and when the probe got it. */
export interface Beat { source: string; k: number; launch: number; t: number }
/** `early` left first but the probe hears it after `late`: the timeline is scrambled for this pair. */
export interface Overtake { early: Beat; late: Beat }
export interface OrderSide {
  /** pairs of pulses the probe hears out of the order they left in, through TMAX */
  pairs: number;
  /** of those, pairs the other reality hears in order (matched by source and pulse number) */
  fresh: number;
  /** the fresh pair the probe finishes hearing first */
  first: Overtake | null;
}
/** One pulse of the drawn pair: its path in the world that scrambles the pair, and when it is how far along. */
export interface PairEnd {
  source: string; hue: number; k: number; launch: number; t: number;
  /** when the same pulse leaves and is heard in the other reality */
  other: { launch: number; t: number };
  legs: Leg[];
  /** (fraction of the last leg covered, root time), for drawing the pulse in flight */
  run: [number, number][];
}
export interface OrderReport {
  a: OrderSide; b: OrderSide;
  /** the first fresh pair, ready to draw: the one that left first, then the one that left second */
  pair: { world: "A" | "B"; ends: [PairEnd, PairEnd] } | null;
  /** edits tried one at a time on the world that holds the first fresh pair: which put that pair back in order */
  cause: { world: "A" | "B"; fixes: Edit[]; tested: number } | null;
}
const ORDER_MARGIN = 0.25;
/** Out of order = left earlier by more than the margin, heard later by more than the margin (as the PROBE readout counts). */
const crossed = (x: Beat, y: Beat): boolean => {
  const [e, l] = x.launch <= y.launch ? [x, y] : [y, x];
  return e.launch + ORDER_MARGIN < l.launch && e.t > l.t + ORDER_MARGIN;
};
function beatsOf(h: Heard): Beat[] {
  const out: Beat[] = [];
  for (const [source, list] of h) for (const p of list) { const em = emitted.get(p); if (em) out.push({ source, k: em.k, launch: p.launch, t: p.t }); }
  return out.sort((x, y) => x.launch - y.launch || x.t - y.t);
}
const beatKey = (b: Beat): string => `${b.source}|${b.k}`;
const pairKey = (o: Overtake): string => `${beatKey(o.early)}~${beatKey(o.late)}`;
/** Every pair of pulses heard out of launch order. Only pulses launched within the longest flight can swap. */
export function overtakes(beats: readonly Beat[]): Map<string, Overtake> {
  const out = new Map<string, Overtake>();
  let span = 0;
  for (const b of beats) span = Math.max(span, b.t - b.launch);
  for (let i = 0; i < beats.length; i++) {
    for (let j = i + 1; j < beats.length && beats[j].launch - beats[i].launch <= span; j++) {
      if (crossed(beats[i], beats[j])) {
        const o: Overtake = beats[i].launch <= beats[j].launch ? { early: beats[i], late: beats[j] } : { early: beats[j], late: beats[i] };
        out.set(pairKey(o), o);
      }
    }
  }
  return out;
}
/** The pair under the other orientation of its key (a world where the two left in the opposite order). */
const flipKey = (k: string): string => k.split("~").reverse().join("~");
/**
 * `fresh` counts only true flips: both pulses are heard in the other reality too (matched by source and pulse number)
 * and are in order there. Pulses one reality never delivers are not counted as a change of order.
 */
function side(mine: Map<string, Overtake>, other: Map<string, Overtake>, there: ReadonlySet<string>): OrderSide {
  let fresh = 0, first: Overtake | null = null;
  for (const [k, o] of mine) {
    if (!there.has(beatKey(o.early)) || !there.has(beatKey(o.late)) || other.has(k) || other.has(flipKey(k))) continue;
    fresh++;
    if (!first || o.early.t < first.early.t) first = o;
  }
  return { pairs: mine.size, fresh, first };
}

// ---------- the path, and how it meets an edit ----------
export interface Leg { from: [number, number]; to: [number, number]; by: string; toName: string; segments: Segment[]; via?: [number, number][] }

/** The route actually taken under PATH·BENT: null when the straight chord is as fast. */
function legRoute(lab: Lab, from: { domain: string; pos: Vec }, local: number, to: Vec): { via: [number, number][]; segments: Segment[] } | null {
  const f = fermatField(lab.tree, from, local, BOX_MIN, BOX_MAX, BENT_N);
  const route = bentLeg(lab.tree, f, from, local, to, march(lab.tree, from, local, { domain: "root", pos: to }, { maxStep: 1 }).rootTime);
  return route && { via: route.via.map((q): [number, number] => [q[0], q[1]]), segments: route.segments };
}

/** The legs a source's news travels: its relay chain from the driver down, then the last hop to the probe. */
function legsOf(lab: Lab, id: string, local: number | null): Leg[] {
  const out: Leg[] = [];
  let e = lab.spec.emitters.find((x) => x.id === id);
  let to: { domain: string; pos: Vec } = { domain: "root", pos: probeSite(lab) }, toName = "probe", when = local;
  for (let n = 0; e && n <= lab.spec.emitters.length; n++) {
    const tl = when ?? launchOf(lab, e.id, 1)?.launchLocal ?? 0, pos = emitterPos(lab, e, tl);
    const a = lab.tree.toRootPos(e.domain, pos), b = lab.tree.toRootPos(to.domain, to.pos);
    const curve = isBent(lab) ? legRoute(lab, { domain: e.domain, pos }, tl, b) : null;
    out.unshift({ from: [a[0], a[1]], to: [b[0], b[1]], by: e.id, toName, ...(curve ?? { segments: march(lab.tree, { domain: e.domain, pos }, tl, to, { maxStep: 1 }).segments }) });
    to = { domain: e.domain, pos }; toName = e.id; when = null;
    const from: string | undefined = e.relay?.from;
    e = from ? lab.spec.emitters.find((x) => x.id === from) : undefined;
  }
  return out;
}

const total = (leg: Leg): number => leg.segments.reduce((s, q) => s + q.length, 0);
const within = (lab: Lab, leg: Leg, test: (domain: string) => boolean): number =>
  leg.segments.filter((q) => lab.tree.get(q.domain).chain.some((d) => d.parent && test(d.id))).reduce((s, q) => s + q.length, 0);

const MIDRUN = "the rules change mid-run";

/** One factual line on how a source's path meets an edit; hit = false when the edit is nowhere on it. */
function meets(a: Lab, b: Lab, legsA: Leg[], legsB: Leg[], source: string, edit: Edit): { hit: boolean; text: string } {
  let miss = "";
  for (const p of edit.parts) {
    if (p.kind === "domain") {
      const inB = b.spec.domains.some((d) => d.id === p.id), lab = inB ? b : a, legs = inB ? legsB : legsA;
      for (const leg of legs) {
        const e = lab.spec.emitters.find((x) => x.id === leg.by);
        if (e && e.domain !== "root" && lab.tree.get(e.domain).chain.some((d) => d.id === p.id)) return { hit: true, text: `${e.id} sits inside ${p.id}` };
      }
      for (const leg of legs) {
        const len = within(lab, leg, (d) => d === p.id);
        if (len > 0) return { hit: true, text: `${legs.length > 1 ? `leg ${leg.by}→${leg.toName}` : leg.via ? "bent path" : "path"} crosses ${p.id}: ${Math.round(len)} of ${Math.round(total(leg))} units` };
      }
      // a bent route can dodge in one reality what it crossed in the other
      const other = inB ? a : b, was = (inB ? legsA : legsB).some((l) => within(other, l, (d) => d === p.id) > 0);
      if (was && legs.some((l) => l.via)) return { hit: true, text: `${inB ? "A" : "B"} crosses ${p.id}; ${inB ? "B" : "A"} bends clear of it` };
      miss ||= `${legs.some((l) => l.via) ? "bent path" : "path"} misses ${p.id}`;
    } else if (p.kind === "emitter") {
      if (p.id === source) return { hit: true, text: "the source itself was changed" };
      if ([...legsA, ...legsB].some((l) => l.by === p.id)) return { hit: true, text: `its driver ${p.id} was changed` };
    } else if (p.kind === "law") {
      const leg = legsB[legsB.length - 1];
      if (!leg) continue;
      const all = Math.round(total(leg)), regions = Math.round(within(b, leg, () => true));
      const wells = Math.round(within(b, leg, (d) => b.spec.domains.some((q) => q.id === d && q.shearMin !== null)));
      const text = p.id === "loss" || p.id === "lossPow" ? `acts inside regions: ${regions} of its ${all} units`
        : p.id === "noise" || p.id === "noisePow" ? `acts inside wells: ${wells} of its ${all} units`
        : p.id === "dim" || p.id === "gauss" || p.id === "spread" ? `sets how strength falls over its ${all} units`
        : p.id === "limit" ? `caps signal speed along its ${all} units`
        : `regions hold ${regions} of its ${all} units`;
      return { hit: true, text };
    } else {
      return { hit: true, text: p.kind === "cut" ? "pulses were removed" : p.kind === "epoch" || p.kind === "arrive" ? MIDRUN : p.kind === "dims" ? "the space itself changed" : "signal speed changed everywhere" };
    }
  }
  return { hit: false, text: miss };
}

function pairEnd(lab: Lab, heard: Heard, beat: Beat): Omit<PairEnd, "other"> | null {
  const pulse = heard.get(beat.source)?.find((q) => emitted.get(q)?.k === beat.k);
  const em = pulse ? emitted.get(pulse) : undefined, src = lab.spec.emitters.find((x) => x.id === beat.source);
  if (!pulse || !em || !src) return null;
  if (isBent(lab) && !fieldOf(lab, em)) fieldOf(lab, em, true);
  const trace = routeOf(lab, em)?.trace
    ?? march(lab.tree, { domain: em.domain, pos: em.pos }, em.launchLocal, { domain: "root", pos: probeSite(lab) }, { maxStep: 1, trace: true }).trace ?? [];
  const [length, end] = trace[trace.length - 1] ?? [0, 0];
  // the trace gives the shape of the flight; its ends are pinned to the launch and arrival the probe recorded
  const stretch = end > em.launchRoot ? (pulse.t - pulse.launch) / (end - em.launchRoot) : 1;
  const run: [number, number][] = length > 0
    ? trace.map(([s, t]): [number, number] => [s / length, pulse.launch + (t - em.launchRoot) * stretch])
    : [[0, pulse.launch], [1, pulse.t]];
  return { source: beat.source, hue: src.hue, k: beat.k, launch: beat.launch, t: beat.t, legs: legsOf(lab, beat.source, pulse.local), run };
}

// ---------- the ledger ----------
export type Cause =
  /** undoing any one of these puts the source's record back to A; `also` = edits that shape the change without being needed */
  | { kind: "undo"; edits: Edit[]; also: Edit[] }
  /** each undo changes the record, none restores it */
  | { kind: "joint"; edits: Edit[] }
  /** no single undo changes anything: each of these is enough by itself */
  | { kind: "either"; edits: Edit[] }
  | { kind: "unknown" };

export interface Row {
  /** why an unchanged source stayed so although an edit meets its path; "" otherwise */
  why: string;
  offset: boolean;
  source: string; hue: number;
  change: Change | null;
  /** does the probe hear it in either reality */
  heard: boolean;
  cause: Cause | null;
  /** how its path meets the edit(s) */
  path: string;
  legsA: Leg[]; legsB: Leg[];
  /** where its pulse stood on the path when each mid-run law change struck, per reality that has such changes */
  strikes: StrikeMark[];
}
/** One pulse and the spots where the mid-run changes of one reality struck it. */
export interface StrikeMark { world: "A" | "B"; launch: number; list: Strike[] }
export interface Effects { edits: Edit[]; rows: Row[]; order: OrderReport }

/**
 * The ledger for a probe standing at p (hidden coordinates are `b`'s). A generator: it yields between small pieces of
 * work and returns the finished ledger.
 */
export function* solveEffects(a: Lab, b: Lab, p: Vec = b.probe): Generator<undefined, Effects> {
  const edits = diffEdits(a.spec, b.spec);
  const oa = observer(a, b, p), ob = observer(b, b, p);
  const ra = yield* read(oa), rb = yield* read(ob);
  const sources = [...b.spec.emitters, ...a.spec.emitters.filter((e) => !b.spec.emitters.some((x) => x.id === e.id))];
  const changes = new Map(sources.map((e) => [e.id, compare(ra.get(e.id), rb.get(e.id))]));
  const changed = sources.filter((e) => changes.get(e.id)).map((e) => e.id);

  // an edit to sources or cuts alone can only reach those sources and whatever relays or loops hang from them
  const reachOf = (edit: Edit): string[] => {
    if (edit.parts.some((q) => q.kind !== "emitter" && q.kind !== "cut")) return changed;
    const hit = new Set(edit.parts.map((q) => q.id.split("|")[0]));
    for (let grew = true; grew;) {
      grew = false;
      for (const e of [...a.spec.emitters, ...b.spec.emitters]) if (!hit.has(e.id) && [e.relay?.from, e.fb?.from].some((f) => f && hit.has(f))) { hit.add(e.id); grew = true; }
    }
    return changed.filter((id) => hit.has(id));
  };
  function* world(spec: WorldSpec, ids: string[]): Generator<undefined, Heard> {
    const key = json(spec);
    if (key === json(a.spec)) return ra;
    if (key === json(b.spec)) return rb;
    return yield* read(observer(newLab(spec), b, p), new Set(ids));
  }

  const restores = new Map<string, Edit[]>(), touches = new Map<string, Edit[]>(), alone = new Map<string, Edit[]>();
  const note = (m: Map<string, Edit[]>, id: string, e: Edit): void => { m.set(id, [...(m.get(id) ?? []), e]); };
  if (changed.length) {
    for (const edit of edits) {
      const ids = reachOf(edit), spec = ids.length ? transplant(b.spec, a.spec, edit) : null;
      if (!spec) continue;
      const h = yield* world(spec, ids);
      for (const id of ids) {
        if (!compare(ra.get(id), h.get(id))) note(restores, id, edit);
        else if (compare(rb.get(id), h.get(id))) note(touches, id, edit);
      }
      yield;
    }
    const stuck = changed.filter((id) => !restores.has(id) && !touches.has(id));
    if (stuck.length) {
      for (const edit of edits) {
        const ids = reachOf(edit).filter((id) => stuck.includes(id)), spec = ids.length ? transplant(a.spec, b.spec, edit) : null;
        if (!spec) continue;
        const h = yield* world(spec, ids);
        for (const id of ids) if (compare(ra.get(id), h.get(id))) note(alone, id, edit);
      }
    }
  }

  // one-edit worlds built on A, shared by every unchanged source that edit meets
  const timed = edits.some((q) => q.parts.some((p) => p.kind === "epoch" || p.kind === "arrive"));
  const solo = new Map<string, Heard | null>();
  const still = sources.filter((e) => !changes.get(e.id)).map((e) => e.id);
  const rows: Row[] = [];
  for (const e of sources) {
    const change = changes.get(e.id) ?? null, id = e.id;
    const cause: Cause | null = !change ? null
      : restores.has(id) ? { kind: "undo", edits: restores.get(id) as Edit[], also: touches.get(id) ?? [] }
      : touches.has(id) ? { kind: "joint", edits: touches.get(id) as Edit[] }
      : alone.has(id) ? { kind: "either", edits: alone.get(id) as Edit[] }
      : { kind: "unknown" };
    const legsA = a.spec.emitters.some((x) => x.id === id) ? legsOf(oa, id, change?.a?.local ?? ra.get(id)?.[0]?.local ?? null) : [];
    const legsB = b.spec.emitters.some((x) => x.id === id) ? legsOf(ob, id, change?.b?.local ?? rb.get(id)?.[0]?.local ?? null) : [];
    const about = cause && cause.kind !== "unknown" ? cause.edits : edits;
    const met = about.map((q) => meets(oa, ob, legsA, legsB, id, q));
    // unchanged although an edit meets its path: try each such edit alone to see whether others offset it
    const cancels: Edit[] = [], inert: Edit[] = [];
    if (!change && (ra.has(id) || rb.has(id))) {
      for (const [i, q] of about.entries()) {
        if (!met[i].hit) continue;
        if (!solo.has(q.id)) {
          const spec = transplant(a.spec, b.spec, q);
          solo.set(q.id, spec ? yield* world(spec, still) : null);
        }
        const h = solo.get(q.id);
        if (h) (compare(ra.get(id), h.get(id)) ? cancels : inert).push(q);
      }
    }
    const strikes: StrikeMark[] = [];
    if (timed) {
      for (const [world, lab, heard, first] of [["A", oa, ra.get(id), change?.a], ["B", ob, rb.get(id), change?.b]] as const) {
        const times = [lab.spec.epoch?.t, lab.spec.arrive?.t].filter((x): x is number => x !== undefined);
        const struck = times.length ? Math.min(...times) : undefined, src = lab.spec.emitters.find((x) => x.id === id);
        if (!src || struck === undefined) continue;
        // the pulse the change is read from, else the first one still in the air when the first change struck
        const pulse = first ?? heard?.find((q) => q.launch < struck && q.t > struck) ?? null;
        const em = pulse ? emitted.get(pulse) : undefined;
        if (!pulse || !em) continue;
        if (isBent(lab) && !fieldOf(lab, em)) { yield; fieldOf(lab, em, true); }
        const list = strikesOf(lab, src, em);
        if (list.length) strikes.push({ world, launch: pulse.launch, list });
      }
    }
    const strike = strikeText(strikes);
    const names = (l: Edit[]): string => l.map((q) => q.label).join(", ");
    const why = cancels.length ? `offset: ${names(cancels)} alone would change it; the other edits cancel that`
      : inert.length ? `tested alone, no effect here: ${names(inert)}` : "";
    rows.push({
      why, offset: cancels.length > 0,
      source: id, hue: e.hue, change, heard: ra.has(id) || rb.has(id), cause, legsA, legsB,
      strikes,
      path: (() => {
        const base = (met.find((m) => m.hit) ?? met.find((m) => m.text))?.text ?? (edits.length ? "no edit lies on its path" : "");
        return strike && base === MIDRUN ? strike : base;
      })(),
    });
    yield;
  }
  // does the probe hear things in another ORDER? A pair of pulses is out of order when the earlier one is heard later
  yield;
  const oa2 = overtakes(beatsOf(ra)), ob2 = overtakes(beatsOf(rb));
  const keysA = new Set(beatsOf(ra).map(beatKey)), keysB = new Set(beatsOf(rb).map(beatKey));
  const sa = side(oa2, ob2, keysB), sb = side(ob2, oa2, keysA);
  const order: OrderReport = { a: sa, b: sb, cause: null, pair: null };
  const lead = sb.first ? { world: "B" as const, o: sb.first } : sa.first ? { world: "A" as const, o: sa.first } : null;
  if (lead) {
    const [mine, other] = lead.world === "B" ? [b.spec, a.spec] : [a.spec, b.spec];
    const pair = [lead.o.early.source, lead.o.late.source], fixes: Edit[] = [];
    let tested = 0;
    for (const edit of edits) {
      const spec = transplant(mine, other, edit);
      if (!spec) continue;
      tested++;
      const h = yield* read(observer(newLab(spec), b, p), new Set(pair));
      const find = (x: Beat): Beat | undefined => beatsOf(h).find((q) => beatKey(q) === beatKey(x));
      const e = find(lead.o.early), l = find(lead.o.late);
      if (e && l && !crossed(e, l)) fixes.push(edit);
      yield;
    }
    order.cause = { world: lead.world, fixes, tested };
    const [at, mineH, otherH] = lead.world === "B" ? [ob, rb, ra] : [oa, ra, rb];
    const theirs = beatsOf(otherH), ends: PairEnd[] = [];
    for (const beat of [lead.o.early, lead.o.late]) {
      yield;
      const end = pairEnd(at, mineH, beat), o = theirs.find((q) => beatKey(q) === beatKey(beat));
      if (end && o) ends.push({ ...end, other: { launch: o.launch, t: o.t } });
    }
    if (ends.length === 2) order.pair = { world: lead.world, ends: [ends[0], ends[1]] };
  }
  // effects in the order the probe learns them, then the untouched, then what it never hears
  const rank = (r: Row): number => (r.change ? r.change.t : r.heard ? 1e6 : 2e6);
  rows.sort((x, y) => rank(x) - rank(y));
  return { edits, rows, order };
}

/** Run the ledger to the end at once (tests, scripts). */
export function effectsOf(a: Lab, b: Lab, p: Vec = b.probe): Effects {
  const g = solveEffects(a, b, p);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

// ---------- words ----------
const spotWords = (k: Strike, launch: number): string => {
  const route = k.bent ? "bent route" : "path";
  const what = k.what ?? "the change";
  const event = k.undo ? `${what} was undone at t ${num(k.t)}`
    : k.domain ? `${what} reached the clock of ${k.domain} at t ${num(k.t)}`
    : `${what} struck at t ${num(k.t)}`;
  if (k.state === "unlaunched") return `its pulse left at t ${n1(launch)}, after ${k.undo ? `${what} was undone` : k.domain ? `${what} reached ${k.domain}` : what} at t ${num(k.t)}`;
  if (k.state === "arrived") return `its pulse from t ${n1(launch)} had already arrived when ${event}`;
  return `its pulse from t ${n1(launch)} was ${Math.round(k.s)} of ${Math.round(k.of)} units along the ${route} when ${event}`;
};

/** Where the pulse was when the mid-run changes struck, in words ("" when no change is involved). */
export function strikeText(marks: readonly StrikeMark[]): string {
  const one = marks.length === 1 && marks[0].world === "B";
  return marks.map((m) => {
    const parts = m.list.slice(0, 3).map((k) => spotWords(k, m.launch));
    return `${one ? "" : `${m.world}: `}${parts.join("; ")}${m.list.length > 3 ? "; …" : ""}`;
  }).join(" | ");
}

const n1 = (x: number): string => x.toFixed(1);

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;

/** The order the probe hears things in, A against B, in words: lines of {text, tone}. */
export function orderLines(o: OrderReport): { text: string; tone: "plain" | "warn" | "good" }[] {
  const lines: { text: string; tone: "plain" | "warn" | "good" }[] = [];
  const { a, b } = o;
  if (!a.pairs && !b.pairs) return [{ text: `ORDER: the probe hears every pulse in the order it left, in A and B`, tone: "good" }];
  if (!a.fresh && !b.fresh) return [{ text: `ORDER: no pair changes order between A and B (heard out of order: A ${a.pairs} · B ${b.pairs})`, tone: "plain" }];
  lines.push({ text: `ORDER: pairs heard out of the order they left: A ${a.pairs} · B ${b.pairs}`, tone: "warn" });
  const lead = b.first ? { world: "B", other: "A", o: b.first } : { world: "A", other: "B", o: a.first as Overtake };
  const { early, late } = lead.o;
  lines.push({
    text: `${plural(b.fresh, "pair")} go out of order in B, ${plural(a.fresh, "pair")} in A (heard in order in the other). First, in ${lead.world} by t ${n1(early.t)}: ${early.source}'s pulse from t ${n1(early.launch)} is heard at t ${n1(early.t)}, after ${late.source}'s from t ${n1(late.launch)} at t ${n1(late.t)}`,
    tone: "plain",
  });
  const c = o.cause;
  if (c) {
    const fixes = c.fixes.map((e) => e.label);
    lines.push({
      text: !c.tested ? "no edit could be undone alone to test it"
        : fixes.length === 1 ? `tested: undo "${fixes[0]}" and that pair is heard in order again`
        : fixes.length ? `tested: undoing any one of ${fixes.map((f) => `"${f}"`).join(" / ")} puts that pair back in order`
        : "tested: no single undo puts that pair back in order",
      tone: "good",
    });
  }
  return lines;
}
const meter = (x: number): string => (x !== 0 && Math.abs(x) < 0.01 ? x.toExponential(1) : x.toPrecision(3));

export function changeText(c: Change, kind?: Channel): string {
  const { a, b } = c;
  if (!a || !b) return `reaches the probe only in ${a ? "A" : "B"}`;
  const k = kind ?? (c.channels.arrival === c.t ? "arrival" : c.channels.strength === c.t ? "strength" : "clarity");
  if (k === "arrival") {
    const d = b.t - a.t;
    return Math.abs(d) <= FORK_DT ? "arrives at another time later on" : `arrives ${n1(a.t)} → ${n1(b.t)} (${Math.abs(d).toFixed(2)} s ${d < 0 ? "sooner" : "later"})`;
  }
  if (k === "strength") return apart(a.flux, b.flux) ? `strength ×${meter(b.flux / a.flux)}` : "strength changes later on";
  return apart(a.clarity, b.clarity) ? `clarity ${meter(a.clarity)} → ${meter(b.clarity)}` : "clarity changes later on";
}

/** The channels besides the first one, each with the time it first shows. */
export function otherChanges(c: Change): string[] {
  if (!c.a || !c.b) return [];
  const first = c.channels.arrival === c.t ? "arrival" : c.channels.strength === c.t ? "strength" : "clarity";
  return (["arrival", "strength", "clarity"] as const).filter((k) => k !== first && c.channels[k] !== undefined)
    .map((k) => `also ${changeText(c, k)}${c.channels[k] !== c.t ? ` from t ${n1(c.channels[k] as number)}` : ""}`);
}

export function causeText(c: Cause): string {
  if (c.kind === "unknown") return "cause not isolated";
  const l = c.edits.map((e) => e.label);
  if (c.kind === "undo") return l.length === 1 ? `cause: ${l[0]}` : `needs all of: ${l.join(" + ")}`;
  return c.kind === "joint" ? `shared by: ${l.join(" + ")}` : `any one of: ${l.join(" / ")}`;
}

/** What was actually tried to earn the cause line. */
export function proofText(c: Cause, source: string): string {
  if (c.kind === "unknown") return "no single undo or single edit explains it";
  if (c.kind === "joint") return `tested: each undo alters ${source}, none restores A`;
  if (c.kind === "either") return "tested: each edit alone is enough";
  const also = c.also.length ? ` · also shaped by ${c.also.map((e) => e.label).join(", ")}` : "";
  return (c.edits.length === 1 ? `tested: undo it and ${source} reads as A` : `tested: undoing any one restores ${source}`) + also;
}
