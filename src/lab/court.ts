import { march } from "../core/strata/index.js";
import { arriveAtPoint, arriveEra, arriveNote, arriveSpans, auditRay, balancingDims, frontReach, frontShift, joinJump, limitAt, limitAtPoint, retain, spreadExponent, transmit } from "../core/laws/index.js";
import { arrivalAt, emissionsUpTo, emitterPos, fastestMover, feedbackAudit, fieldOf, isBent, launchOf, moveSel, newLab, probeHidden } from "./lab.js";
import type { Emission, Lab } from "./lab.js";
import { arrivesOf, epochsOf, hiddenAxes, lawsOf, regimesOf, wellIds } from "./world.js";

/**
 * The Court: does this world's own law set keep its own principles? Five principles, each judged by sweeping the
 * world rather than reading one probe, each verdict backed by a witness that the player can reproduce:
 *  - ENERGY  the Gauss law balances at every radius, and no tap or fan-out adds energy
 *  - LOOPS   feedback stays bounded (no Zeno loop that closes in ~0 s, no runaway)
 *  - ORDER   can any sampled position hear a relayed effect BEFORE its cause? (observer-relative scramble, not a paradox)
 *  - MEDIUM  how far signal speeds differ; a uniform medium can never reverse a cause and its effect (triangle inequality)
 *  - INFO    no channel gains fidelity (a guard plus the worst channel measured)
 * This audits the model's own invariants. It says nothing about real physics.
 */
export type PrincipleId = "energy" | "loops" | "order" | "medium" | "info";
export type Verdict = "holds" | "permits" | "violated";
export interface Finding { id: PrincipleId; verdict: Verdict; line: string }
export interface Judgement { findings: Finding[]; violated: number; permits: number; clean: boolean; t: number }

export const PRINCIPLES: PrincipleId[] = ["energy", "loops", "order", "medium", "info"];
export const GRID = [10, 26, 42, 58, 74, 90];
export const REVERSE_MARGIN = 0.25;

const MARCH = { maxStep: 1 };
const pct = (x: number): string => `${(x * 100).toFixed(x >= 0.995 || x === 0 ? 0 : 1)}%`;
const cache = new WeakMap<Lab, { key: string; value: Judgement }>();

/** judged at a snapshot time (clocks drift): at least 40 s, in 20 s steps, so pulses exist and play does not recompute every frame */
export const courtTime = (t: number): number => Math.max(40, Math.round(t / 20) * 20);

/** How a seam is named: `EPOCH t60` for the only change, `EPOCH 2/3 t120` when the world has several (the verdict names the seam). */
const seamTag = (i: number, n: number, t: number): string => (n > 1 ? `EPOCH ${i + 1}/${n} t${Math.round(t)}` : `EPOCH t${Math.round(t)}`);

/**
 * A broken law change (EPOCH), or null. Every consecutive pair of regimes is judged in time order: the regime a change
 * brings in must itself balance, and the energy in flight must survive the join. The first violated seam is named.
 */
function epochFault(lab: Lab): string | null {
  const eps = epochsOf(lab.spec);
  if (eps.length === 0) return null;
  const regimes = regimesOf(lab.spec), axes = 2 + hiddenAxes(lab.spec);
  for (let i = 0; i < eps.length; i++) {
    const ep = eps[i], base = regimes[i], post = regimes[i + 1];
    const tag = seamTag(i, eps.length, ep.t);
    if (post.dim < axes) return `${tag}: DIM ${post.dim} holds only ${post.dim} axes; this world has ${axes}`;
    const bad = [3, 10, 30, 70].map((r) => auditRay(post, [], new Set(), 100, r)).find((a) => a.verdict !== "conserved");
    if (bad) {
      const n = spreadExponent(post), free = post.spread !== undefined;
      return `${tag}: after it ${free ? `D${post.dim}·r^-${n}` : `D${post.dim}·${post.gauss}`} ${bad.relResidual > 0 ? "CREATES +" : "DESTROYS "}${Math.abs(bad.relResidual * 100).toFixed(0)}% at r ${bad.r}`;
    }
    if (post.loss > 0 && post.lossPow !== undefined && post.lossPow !== 1) return `${tag}: absorption is not additive after it (ABSORB ${post.lossPow})`;
    if (lab.spec.emitters.length === 0 || ep.join === "energy") continue;
    for (const rc of [3, 10, 30, 70]) {
      const j = joinJump(base, post, "flux", rc);
      if (Math.abs(j) > 1e-9) return `${tag} D${base.dim}→D${post.dim}: flux join ${j > 0 ? "adds +" : "loses "}${Math.abs(j * 100).toFixed(0)}% energy at r ${rc} · JOIN ENERGY fixes`;
    }
  }
  return null;
}

function energy(lab: Lab): Finding {
  const laws = lawsOf(lab.spec);
  // geometry before flux: hidden coordinates are real distances, so a law space smaller than the world cannot hold it
  const axes = 2 + hiddenAxes(lab.spec);
  if (laws.dim < axes) return { id: "energy", verdict: "violated", line: `✗ DIM ${laws.dim} holds only ${laws.dim} axes; this world has ${axes} · D${axes}+ needed` };
  const bad = [3, 10, 30, 70].map((r) => auditRay(laws, [], new Set(), 100, r)).find((a) => a.verdict !== "conserved");
  if (bad) {
    const rel = bad.relResidual * 100;
    const free = laws.spread !== undefined;
    const n = spreadExponent(laws), fix = balancingDims(n);
    const tag = free ? `D${laws.dim}·r^-${n}` : `D${laws.dim}·${laws.gauss}`;
    const hint = !free ? "" : fix.length ? ` · D${fix.join("/D")} balances r^-${n}` : ` · no whole dimension balances r^-${n}`;
    return { id: "energy", verdict: "violated", line: `✗ ${tag}: flux ${rel > 0 ? "CREATES +" : "DESTROYS "}${Math.abs(rel).toFixed(0)}% at r ${bad.r}${hint}` };
  }
  if (laws.loss > 0 && laws.lossPow !== undefined && laws.lossPow !== 1) {
    const two = transmit(laws, 4) ** 2, one = transmit(laws, 8);
    return { id: "energy", verdict: "violated", line: `✗ absorption is not additive (ABSORB ${laws.lossPow}): two 4-unit stretches pass ${pct(two)}, one 8-unit stretch passes ${pct(one)}` };
  }
  const ef = epochFault(lab);
  if (ef) return { id: "energy", verdict: "violated", line: `✗ ${ef}` };
  const fa = feedbackAudit(lab);
  if (fa.amplifier) {
    const fan = new Map<string, number>();
    let hot = "";
    for (const e of lab.spec.emitters) if (e.fb) {
      fan.set(e.fb.from, (fan.get(e.fb.from) ?? 0) + e.fb.gain);
      if (e.fb.gain > 1 && !hot) hot = `${e.id} gain ${e.fb.gain.toFixed(2)} > 1`;
    }
    if (!hot) for (const [id, g] of fan) if (g > 1 && !hot) hot = `${id} fans out ×${g.toFixed(2)}`;
    return { id: "energy", verdict: "violated", line: `✗ energy created: ${hot || "a tap multiplies energy"}` };
  }
  const eps = epochsOf(lab.spec), regimes = regimesOf(lab.spec);
  const epNote = eps.map((ep, i) => {
    const before = regimes[i], post = regimes[i + 1], tag = seamTag(i, eps.length, ep.t);
    return post.dim === before.dim ? ` · ${tag} keeps D${before.dim}` : ` · ${tag} D${before.dim}→D${post.dim} ${ep.join === "energy" ? "conserves energy in flight" : "joins cleanly"}`;
  }).join("");
  return { id: "energy", verdict: "holds", line: `✓ Gauss holds at D${laws.dim}${laws.spread !== undefined ? ` (r^-${laws.spread})` : ""} · ${lab.spec.emitters.some((e) => e.fb) ? "no tap adds energy" : "no loops"}${epNote}` };
}

function loops(lab: Lab): Finding {
  const w = feedbackAudit(lab).worst;
  if (!w) return { id: "loops", verdict: "holds", line: "✓ no feedback loops" };
  const path = w.path.join("→");
  if (w.verdict === "zeno") return { id: "loops", verdict: "violated", line: `✗ ZENO ${path}: closes in ${w.minDelay.toFixed(3)}s` };
  if (w.verdict === "runaway") return { id: "loops", verdict: "violated", line: `✗ RUNAWAY ${path} +${w.rate.toFixed(3)}/s` };
  return { id: "loops", verdict: "holds", line: `✓ bounded: ${path} ${w.verdict}` };
}

/** The cause pulse of a relay effect (pulse k of its source), or null if the source is gone or the pulse was cut. */
function causeOf(s: Lab, eff: Emission, srcId: string): Emission | null {
  const e = s.spec.emitters.find((x) => x.id === srcId);
  if (!e) return null;
  const L = launchOf(s, srcId, eff.k);
  if (!L) return null;
  return { emitter: srcId, hue: e.hue, k: eff.k, domain: e.domain, pos: emitterPos(s, e, L.launchLocal), launchLocal: L.launchLocal, launchRoot: L.launchRoot };
}

/** Effect lead over cause at a probe position: > 0 means the effect arrived first. Under PATH·BENT the lab's own bent arrivals are used (fields must be solved first). */
function lead(s: Lab, eff: Emission, srcId: string): number | null {
  const cause = causeOf(s, eff, srcId);
  return cause ? arrivalAt(s, cause) - arrivalAt(s, eff) : null;
}

/**
 * Which edit's era a reversal belongs to, from the cause's launch to the last of the pair being heard:
 * across-X when edit X strikes or is undone inside that window, else pre-X / post-X / undone-X (X named; plain ARRIVE for one unnamed edit).
 */
function eraOf(s: Lab, eff: Emission, srcId: string, d: number): string {
  const heard = arrivalAt(s, eff);
  // with a front the edit strikes at the probe LATE (distance from the origin over the front speed): the era is the probe's own
  const edits = arriveAtPoint(arrivesOf(s.spec), [...s.probe, ...probeHidden(s)]);
  return arriveEra(lawsOf(s.spec), edits, launchOf(s, srcId, eff.k)!.launchRoot, Math.max(heard, heard + d));
}

/** Moments that put each regime under the Court's eye: before, at and well after every strike and undo, and the middle of every finite regime. */
function eraTimes(lab: Lab, t: number): number[] {
  const edits = arrivesOf(lab.spec);
  if (edits.length === 0) return [t];
  const out = new Set<number>([t]);
  for (const a of edits) {
    const reach = frontReach(a);
    for (const b of a.until === undefined ? [a.t] : [a.t, a.until]) { out.add(b - 20); out.add(b); out.add(b + 40); if (reach > 0) { out.add(b + reach / 2); out.add(b + reach); out.add(b + reach + 40); } }
  }
  for (const sp of arriveSpans(lawsOf(lab.spec), edits)) if (sp.to !== Infinity) out.add((sp.from + sp.to) / 2);
  return [...out].filter((x) => x > 0).sort((x, y) => x - y);
}

function order(lab: Lab, t: number): Finding {
  const relays = lab.spec.emitters.filter((e) => e.relay);
  if (relays.length === 0) return { id: "order", verdict: "holds", line: "✓ no relays: nothing to reverse" };
  // a scratch lab keeps the live probe untouched. Under PATH·BENT the probe hears through Fermat paths (the same
  // arrivals the Observatory shows); a relay launches when it hears its cause along the same Fermat path.
  const s = newLab(lab.spec);
  s.exact = true; // relays launch along the Fermat path too: every launch exact, fields solved on demand
  const bent = isBent(s);
  // under ARRIVE one snapshot would miss a regime: also judge before, at and well after the change
  const ar = arrivesOf(lab.spec).length > 0;
  const times = eraTimes(lab, t);
  let era = "";
  s.t = t; s.probeZ = lab.probeZ; s.probeW = lab.probeW;
  let cells = 0, hit = 0, worst = 0, at = "", who = "";
  // one batch of relay effects for every position; a bent world solves each pulse's field once (the probe only samples it)
  // and looks at the newest pulse of each relay at the era moments, three at the snapshot
  const pulses = times.flatMap((q) => emissionsUpTo(s, q, bent && q !== t ? 1 : 3)).filter((em) => relays.some((q) => q.id === em.emitter));
  if (bent) {
    for (const em of pulses) {
      fieldOf(s, em, true);
      const r = relays.find((q) => q.id === em.emitter);
      const c = r && r.relay ? causeOf(s, em, r.relay.from) : null;
      if (c) fieldOf(s, c, true);
    }
  }
  for (const y of GRID) for (const x of GRID) {
    moveSel(s, { kind: "probe", id: "probe" }, [x, y]);
    cells++;
    let reversed = false;
    for (const em of pulses) {
      const r = relays.find((q) => q.id === em.emitter);
      if (!r || !r.relay) continue;
      const d = lead(s, em, r.relay.from);
      if (d !== null && d > REVERSE_MARGIN) {
        reversed = true;
        if (d > worst) { worst = d; at = `(${x},${y})`; who = `${r.id} before ${r.relay.from}`; era = ar ? ` · ${eraOf(s, em, r.relay.from, d)}` : ""; }
      }
    }
    if (reversed) hit++;
  }
  const basis = bent ? " · bent paths" : "";
  if (hit === 0) return { id: "order", verdict: "holds", line: `✓ every cause first at all ${cells} positions${basis}` };
  return { id: "order", verdict: "permits", line: `△ ${hit}/${cells} positions hear effects first · ${at} hears ${who} by ${worst.toFixed(1)}s${era}${basis}` };
}

/** Lowest and highest signal speed (root length per root time) anywhere in the medium at time t. */
export function speedRange(lab: Lab, t: number): { lo: number; hi: number; root: number } {
  const root = lab.spec.rootSpeed;
  let lo = root, hi = root;
  for (const d of lab.tree.domains()) {
    const uni = lab.tree.uniformAt !== null && lab.tree.uniformAt(t, d.centerRoot);
    const v = lab.tree.laneSpeed(d, t);
    const sh = d.shear && !uni ? d.shear(Array.from({ length: lab.tree.dim }, () => 0)) : 1;
    hi = Math.max(hi, v); lo = Math.min(lo, v * Math.min(1, sh));
  }
  return { lo, hi, root };
}

/** Fastest signal speed any domain ever reaches (root units) on a 20 s grid over the Observatory's 240 s timeline. */
export function fastestEver(lab: Lab): { id: string; v: number } {
  let best = { id: "root", v: lab.spec.rootSpeed };
  for (let t = 0; t <= 240; t += 20) for (const d of lab.tree.domains()) {
    const v = lab.tree.laneSpeed(d, t);
    if (v > best.v) best = { id: d.id, v };
  }
  return best;
}

/** Every moment some domain's regime strikes or is undone: the edit times, each pushed back by a front's delay to every domain centre and to the farthest corner. */
function edgeTimes(lab: Lab): number[] {
  const out = new Set<number>();
  for (const a of arrivesOf(lab.spec)) {
    const shifts = a.front ? [0, frontReach(a), ...lab.tree.domains().map((d) => frontShift(a, d.centerRoot))] : [0];
    for (const b of a.until === undefined ? [a.t] : [a.t, a.until]) for (const sh of shifts) out.add(b + sh);
  }
  return [...out].sort((x, y) => x - y);
}

/** The times the Court samples: a 20 s grid, plus the instants just before and at an ARRIVE change. */
function sampleTimes(lab: Lab): number[] {
  const ts: number[] = [];
  for (let t = 0; t <= 240; t += 20) ts.push(t);
  for (const b of edgeTimes(lab)) ts.push(b - 0.01, b);
  return ts.sort((x, y) => x - y);
}

/** First lane that carries signals over the speed limit in force AT THAT TIME (the limit may be changed by ARRIVE). */
export function overLimit(lab: Lab): { id: string; v: number; t: number; limit: number } | null {
  const base = lawsOf(lab.spec), root = lab.spec.rootSpeed;
  let worst: { id: string; v: number; t: number; limit: number } | null = null;
  for (const t of sampleTimes(lab)) {
    for (const d of lab.tree.domains()) {
      const limit = limitAtPoint(base, arrivesOf(lab.spec), d.centerRoot, t);
      if (limit === undefined) continue;
      const v = lab.tree.laneSpeed(d, t);
      if (v > limit * root * (1 + 1e-9) && (worst === null || v > worst.v)) worst = { id: d.id, v, t, limit };
    }
  }
  return worst;
}
function medium(lab: Lab, t: number): Finding {
  const ars = arrivesOf(lab.spec), ar = ars.length > 0, base = lawsOf(lab.spec);
  let { lo, hi } = speedRange(lab, t);
  const root = lab.spec.rootSpeed;
  // a medium or clock change mid-run: a pulse in flight crosses both regimes, so the speeds of both count
  if (ar) for (const tt of edgeTimes(lab).flatMap((b) => [b - 0.01, b])) { const q = speedRange(lab, tt); lo = Math.min(lo, q.lo); hi = Math.max(hi, q.hi); }
  const limit = limitAt(base, ars, lab.spec.epoch?.front ? lab.spec.epoch.t : t);
  const note = arriveNote(ars), noteF = arriveNote(ars, root);
  const fr = lab.spec.epoch?.front, afr = ars[0]?.front;
  let frontNote = "";
  if (afr) {
    // an arrival change that spreads must not outrun the ceiling of the world it spreads through: the limit in force just before it strikes, else the fastest signal that world carries
    const fast0 = fastestEver(lab), lim0 = limitAt(base, ars, ars[0].t - 0.01), ceil = lim0 !== undefined ? lim0 * root : fast0.v;
    if (afr.speed > ceil * (1 + 1e-9)) {
      return { id: "medium", verdict: "violated", line: `✗ ARRIVE front runs ×${(afr.speed / root).toFixed(2)} of root: faster than ${lim0 !== undefined ? `the limit ×${lim0}` : `any signal (fastest ×${(fast0.v / root).toFixed(2)})`}` };
    }
    frontNote = ` · ARRIVE front ×${(afr.speed / root).toFixed(2)} within the ceiling`;
  }
  if (fr) {
    // a law change that spreads must not outrun the world's own speed ceiling: the declared LIMIT, else the fastest signal it carries
    const fast0 = fastestEver(lab), ceil = limit !== undefined ? limit * root : fast0.v;
    if (fr.speed > ceil * (1 + 1e-9)) {
      return { id: "medium", verdict: "violated", line: `✗ EPOCH front runs ×${(fr.speed / root).toFixed(2)} of root: faster than ${limit !== undefined ? `the limit ×${limit}` : `any signal (fastest ×${(fast0.v / root).toFixed(2)})`}` };
    }
    frontNote += ` · EPOCH front ×${(fr.speed / root).toFixed(2)} within the ceiling`;
  }
  const over = overLimit(lab);
  if (over) {
    return { id: "medium", verdict: "violated", line: ar
      ? `✗ ${over.id} carries signals ×${(over.v / root).toFixed(2)} of root at t${Math.round(over.t)}: over the limit ×${over.limit} then${noteF}`
      : `✗ ${over.id} carries signals ×${(over.v / root).toFixed(2)} of root: over the limit ×${over.limit}` };
  }
  // a source that travels is held to the same ceiling as a signal: the declared LIMIT, else (as a note) the fastest signal
  const mv = fastestMover(lab);
  if (mv && limit !== undefined && mv.v > limit * root * (1 + 1e-9)) {
    return { id: "medium", verdict: "violated", line: `✗ source ${mv.id} travels ×${(mv.v / root).toFixed(2)} of root: over the limit ×${limit}${note}` };
  }
  const moveNote = mv ? (mv.v > hi * (1 + 1e-9) ? ` · ${mv.id} outruns every signal (×${(mv.v / root).toFixed(2)}): its pulses can reach a probe ahead in reverse` : ` · ${mv.id} travels ×${(mv.v / root).toFixed(2)}`) : "";
  if (hi - lo <= 1e-9 * root) return { id: "medium", verdict: "holds", line: `✓ one signal speed: order cannot scramble${frontNote}${note}${moveNote}` };
  return { id: "medium", verdict: "permits", line: `△ signals ×${(lo / root).toFixed(2)}–×${(hi / root).toFixed(2)} of root: order can scramble${limit !== undefined ? ` · limit ×${limit} respected` : ""}${frontNote}${note}${moveNote}` };
}

const PROBES: [number, number][] = [[12, 12], [88, 12], [50, 50], [12, 88], [88, 88]];

function info(lab: Lab): Finding {
  const laws = lawsOf(lab.spec), wells = wellIds(lab.spec), hid = probeHidden(lab);
  let worst = 1, where = "";
  for (const e of lab.spec.emitters.slice(0, 6)) {
    const from = emitterPos(lab, e), a = lab.tree.toRootPos(e.domain, from);
    for (const [x, y] of PROBES) {
      const to = [x, y, ...hid], r = Math.hypot(...a.map((v, i) => v - (to[i] ?? 0)));
      const segs = march(lab.tree, { domain: e.domain, pos: from }, e.phase + e.period, { domain: "root", pos: to }, MARCH).segments;
      const f = auditRay(laws, segs, wells, 100, r).fidelity;
      if (!(f > 0) || f > 1 + 1e-12) return { id: "info", verdict: "violated", line: `✗ ${e.id}→(${x},${y}) fidelity ${f}: a channel created information` };
      if (f < worst) { worst = f; where = `${e.id}→(${x},${y})`; }
    }
  }
  // data processing: cutting a channel in two must not beat leaving it whole. Cascade of two 4-unit stretches vs one 8-unit stretch.
  // Judged for the first regime and, if the world has an epoch, again for the regime after it (a law change can introduce the fault).
  const eps = epochsOf(lab.spec), regimes = regimesOf(lab.spec);
  const fades: Finding[] = [];
  for (const [l, tag] of [[laws, ""], ...eps.map((ep, i) => [regimes[i + 1], `${seamTag(i, eps.length, ep.t)}: after it `] as [typeof laws, string])] as [typeof laws, string][]) {
    if (!(l.noise > 0 && wells.size > 0 && l.noisePow !== undefined && l.noisePow !== 1)) continue;
    const two = retain(l, 4) ** 2, one = retain(l, 8);
    const w = `two 4-unit well stretches keep ${pct(two)}, one 8-unit stretch keeps ${pct(one)}`;
    if (two > one * (1 + 1e-9)) fades.push({ id: "info", verdict: "violated", line: `✗ ${tag}FADE ${l.noisePow} creates information: ${w} (cutting a channel improves it)` });
    else if (two < one * (1 - 1e-9)) fades.push({ id: "info", verdict: "permits", line: `△ ${tag}FADE ${l.noisePow}: ${w} (a boundary tax: cutting costs fidelity)` });
  }
  const worstFade = fades.find((f) => f.verdict === "violated") ?? fades[0];
  if (worstFade) return worstFade;
  return { id: "info", verdict: "holds", line: laws.noise === 0 || !where ? "✓ no noise law: every channel keeps 100%" : `✓ none gains · worst ${where} keeps ${pct(worst)}` };
}

/** Judge a lab's world (cached per revision and snapshot time). Reads the lab, never changes it. */
export function court(lab: Lab): Judgement {
  const t = courtTime(lab.t);
  const key = `${lab.rev}|${t}`;
  const hit = cache.get(lab);
  if (hit && hit.key === key) return hit.value;
  const findings = [energy(lab), loops(lab), order(lab, t), medium(lab, t), info(lab)];
  const violated = findings.filter((f) => f.verdict === "violated").length;
  const value: Judgement = { findings, violated, permits: findings.filter((f) => f.verdict === "permits").length, clean: violated === 0, t };
  cache.set(lab, { key, value });
  return value;
}

export const courtHeader = (j: Judgement): string =>
  `${j.clean ? "✓ NO PRINCIPLE BROKEN" : `✗ ${j.violated} PRINCIPLE${j.violated === 1 ? "" : "S"} BROKEN`}${j.permits ? ` · ${j.permits} permitted` : ""}`;
