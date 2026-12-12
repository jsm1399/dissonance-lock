import { settleBent, FRONT_STEPS, auditEmitter, causalOrder, feedbackAudit, hasFeedback, metrics, triangulate, zetaFix } from "./lab.js";
import { LAWFUL, LOSSPOW_STEPS, LOSS_STEPS, NOISE_STEPS, SPREAD_STEPS, fluxPart, spreadExponent } from "../core/laws/index.js";
import type { Join, Laws } from "../core/laws/index.js";
import { hashSeed, rng } from "../game/rng.js";
import { court, fastestEver } from "./court.js";
import type { Lab } from "./lab.js";
import { lawsOf, packJson, roundWorld } from "./world.js";
import type { WorldSpec } from "./world.js";

/**
 * Calibration Trials: broken worlds that the player repairs with the Observatory's own tools.
 * Every goal is judged by an instrument the Observatory already trusts (the loop stability audit, the energy
 * account, the zeta clock fix), so a trial can never be passed by flattering a scoreboard.
 */
export interface TrialState { ok: boolean; status: string }

/** Per-attempt context from the Observatory: the player's current guess when the world's laws are hidden. */
/** The post-change regime the player proposes in an "unknown aftermath" trial (THEN·DIM, THEN·GAUSS, JOIN). */
export interface PostGuess { dim: number; gauss: Laws["gauss"]; join: Join; /** absorption of the new regime (Trials 23, 24) */ loss?: number; /** information loss per unit length in wells after the change (Trial 24) */ noise?: number; /** length exponent of the new regime's absorption (1 = additive; Trial 25) */ lossPow?: number; /** length exponent of its information loss (Trial 25) */ noisePow?: number; /** flux exponent of the new regime, free of its dimension (Trial 26) */ spread?: number }

export interface TrialCtx { guess: Laws | null; /** attempt seed, for seeded trials */ seed?: number; /** post-change guess (Trial 22) */ post?: PostGuess | null }

export interface Trial {
  id: string;
  name: string;
  /** one line, what is wrong and what to achieve */
  brief: string;
  /** seeded trials: the brief for one attempt (data differs per seed) */
  briefFor?(seed: number): string;
  /** the broken world (`seed` varies hidden-law trials between attempts) */
  world(seed?: number): WorldSpec;
  /** hidden-law trial: the true laws for a seed. The knobs then turn the player's guess, not the world. */
  hidden?(seed: number): Laws;
  /** unknown-aftermath trial: the true regime AFTER the change for a seed. THEN·DIM / THEN·GAUSS / JOIN then turn the player's guess. */
  thenHidden?(seed: number): PostGuess;
  /** scrub time the trial is set at */
  t: number;
  /** where the probe starts (default: the default probe) */
  probe?: { x: number; y: number; z?: number; w?: number };
  /** only the probe may change: judged at the trial's own time, wherever the player has scrubbed */
  probeOnly?: boolean;
  check(lab: Lab, ctx?: TrialCtx): TrialState;
}

type Em = WorldSpec["emitters"][number];
const em = (o: Partial<Em> & Pick<Em, "id" | "pos">): Em => ({ domain: "root", period: 40, phase: 0, hue: 190, ...o });

const rate = (r: number): string => `${r >= 0 ? "+" : ""}${r.toFixed(3)}/s`;

export const TRIALS: Trial[] = [
  {
    id: "runaway", name: "Runaway",
    brief: "A and B re-emit each other and every round trip is louder. Make the loop die out; do not remove it.",
    t: 0,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [
        em({ id: "A", pos: [10, 50], hue: 190, fb: { from: "B", delay: 1, gain: 1.3 } }),
        em({ id: "B", pos: [40, 50], hue: 40, fb: { from: "A", delay: 1, gain: 1.3 } }),
      ],
    }),
    check(lab) {
      if (!hasFeedback(lab)) return { ok: false, status: "the loop is gone: keep it, tame it" };
      const a = feedbackAudit(lab), w = a.worst;
      if (!w) return { ok: false, status: "no loop left: keep it, tame it" };
      const ok = w.verdict === "damped" && w.rate <= -0.01;
      return { ok, status: `${w.verdict.toUpperCase()} ${rate(w.rate)} · need damped, faster than -0.010/s` };
    },
  },
  {
    id: "ring", name: "Ring Forever",
    brief: "This loop fades away. Tune it so it rings forever: neither fading nor growing.",
    t: 0,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [
        em({ id: "A", pos: [10, 50], hue: 190, fb: { from: "B", delay: 1, gain: 0.8 } }),
        em({ id: "B", pos: [40, 50], hue: 40, fb: { from: "A", delay: 1, gain: 1 } }),
      ],
    }),
    check(lab) {
      if (!hasFeedback(lab)) return { ok: false, status: "the loop is gone: keep it" };
      const w = feedbackAudit(lab).worst;
      if (!w) return { ok: false, status: "no loop left: keep it" };
      return { ok: w.verdict === "marginal", status: `${w.verdict.toUpperCase()} ${rate(w.rate)} · need within ±0.002/s` };
    },
  },
  {
    id: "clock", name: "Quiet the Clock",
    brief: "Z is a zeta beacon whose clock drifts. Make the probe's calibration read as arithmetic time again.",
    t: 110,
    world: () => ({
      v: 1, rootSpeed: 6,
      domains: [{ id: "f", parent: "root", origin: [20, 50], scale: 1, extent: 6, echoSpeed: 6, rate: 3, shearMin: null, changes: [[90, 2], [96, 3.5]] }],
      emitters: [em({ id: "Z", domain: "f", pos: [0, 0], zeta: 3 })],
    }),
    check(lab) {
      const f = zetaFix(lab);
      if (!f || !f.fix) return { ok: false, status: "probe is still listening…" };
      const dev = `${(f.deviation * 100).toFixed(2)}%`;
      return { ok: f.verdict === "baseline" && f.identified, status: `${f.verdict.toUpperCase()} · deviation ${dev} · need baseline (< 0.30%)` };
    },
  },
  {
    id: "fanout", name: "Fan-Out",
    brief: "S feeds two re-emitters and together they send out more energy than S gave. Make the world passive, keep both taps.",
    t: 0,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [
        em({ id: "S", pos: [50, 10], period: 6, hue: 130 }),
        em({ id: "A", pos: [20, 70], hue: 190, fb: { from: "S", delay: 1, gain: 0.7 } }),
        em({ id: "B", pos: [80, 70], hue: 40, fb: { from: "S", delay: 1, gain: 0.7 } }),
      ],
    }),
    check(lab) {
      const taps = lab.spec.emitters.filter((e) => e.fb);
      if (taps.length < 2) return { ok: false, status: "both taps must stay" };
      const sum = taps.reduce((s, e) => s + (e.fb?.gain ?? 0), 0);
      const strong = taps.every((e) => (e.fb?.gain ?? 0) >= 0.25);
      const a = feedbackAudit(lab);
      return { ok: !a.amplifier && strong, status: `${a.amplifier ? "✗ energy created" : "✓ passive"} · fan-out ${sum.toFixed(2)} · need ≤ 1.00, each tap ≥ 0.25` };
    },
  },
  {
    id: "heavy", name: "Heavy Space",
    brief: "Space here has 4 dimensions, but the flux law runs away and the audit says energy is CREATED. Keep DIM at 4 and make the audit read conserved.",
    t: 20,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [em({ id: "E", pos: [20, 50], period: 4 })],
      laws: { ...LAWFUL, dim: 4, gauss: "runaway" },
    }),
    check(lab) {
      const au = auditEmitter(lab, "E");
      const L = lawsOf(lab.spec);
      if (!au) return { ok: false, status: "no pulse yet" };
      const v = au.audit.verdict;
      return { ok: v === "conserved" && L.dim === 4, status: `energy ${v.toUpperCase()} · DIM ${L.dim} · need conserved at DIM 4` };
    },
  },
  {
    id: "universe", name: "Which Universe?",
    brief: "Six laws are hidden. Select E: read LAWS, ECHO and AUDIT. Set TIME, MEDIUM, DIM, LOSS, NOISE, GAUSS to match. RESET draws a new universe.",
    t: 100,
    hidden: (seed) => hiddenLaws(seed),
    world: (seed = 1) => ({
      v: 1, rootSpeed: 6,
      domains: [
        { id: "m", parent: "root", origin: [30, 62], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: null, changes: [] },
        { id: "w", parent: "root", origin: [60, 64], scale: 1, extent: 9, echoSpeed: 6, rate: 1, shearMin: 0.2, changes: [] },
        { id: "f", parent: "root", origin: [60, 40], scale: 1, extent: 12, echoSpeed: 6, rate: 3, shearMin: null, changes: [] },
      ],
      emitters: [
        em({ id: "E", domain: "m", pos: [0, 0], period: 4, hue: 190 }),
        em({ id: "Z", domain: "f", pos: [0, 0], zeta: 2, hue: 40 }),
      ],
      laws: hiddenLaws(seed),
    }),
    check(lab, ctx) {
      const g = ctx?.guess, h = lawsOf(lab.spec);
      if (!g) return { ok: false, status: "no guess yet" };
      const ok = g.time === h.time && g.medium === h.medium && g.dim === h.dim && g.loss === h.loss && g.noise === h.noise && g.gauss === h.gauss;
      return { ok, status: `guess ${g.time} · ${g.medium} · D${g.dim} · loss ${g.loss} · noise ${g.noise} · ${g.gauss}${ok ? "" : " · measure, then set the knobs"}` };
    },
  },
  {
    id: "sightline", name: "Clear Sightline",
    probeOnly: true,
    brief: "A well bends the echoes, so the probe array misreads E. Move the probe until TRI reads FLAT (it then finds E's hidden height). Leave the sky alone.",
    t: 80,
    world: sightlineWorld,
    check(lab) {
      const base = sightlineWorld();
      const kept = base.domains.every((b) => {
        const d = lab.spec.domains.find((x) => x.id === b.id);
        return d && d.origin[0] === b.origin[0] && d.origin[1] === b.origin[1] && d.extent === b.extent && d.rate === b.rate && d.shearMin === b.shearMin;
      });
      if (!kept) return { ok: false, status: "the sky was changed: leave the well and the fast lane where they are" };
      const tr = triangulate(lab, "E");
      if (!tr) return { ok: false, status: "array listening…" };
      return { ok: tr.verdict === "flat", status: `${tr.verdict.toUpperCase()} · misfit ${tr.fix.residual.toFixed(4)}s · reads depth ${tr.fix.depth.toFixed(1)} · need flat` };
    },
  },
  {
    id: "heading", name: "Hidden Heading",
    brief: "E hides off your plane in a 4D world. TRI's lifted arrays read its signed hidden coordinates (z, w). Fly the probe there (Z / I, Shift reverses, steps of 4) until TRI reads E in your slice. Leave E alone.",
    t: 80,
    world: headingWorld,
    check(lab) {
      const base = headingWorld().emitters[0];
      const e = lab.spec.emitters.find((x) => x.id === "E");
      if (!lab.spec.bulk2 || !e || e.z !== base.z || e.w !== base.w || e.pos[0] !== base.pos[0] || e.pos[1] !== base.pos[1]) {
        return { ok: false, status: "E must stay where it is, in 4D: find it, do not move it" };
      }
      const tr = triangulate(lab, "E");
      if (!tr) return { ok: false, status: "array listening…" };
      const d = tr.fix.depth;
      return { ok: tr.verdict === "flat" && d <= HEADING_TOL, status: `${tr.verdict.toUpperCase()} · reads ${d.toFixed(1)} hidden units away · need ≤ ${HEADING_TOL}` };
    },
  },
  {
    id: "common", name: "Common Slice",
    brief: "E and F share a hidden address; G hides at the same distance but somewhere else. Open VIEW·SLICE (V) on plane ZW (S) to see them, then fly the probe (drag, or Z / I) to the slice E and F share: TRI must read both in your plane. Leave the sky alone.",
    t: 80,
    world: commonWorld,
    check(lab) {
      const base = commonWorld().emitters;
      const same = lab.spec.bulk2 && base.every((b) => {
        const e = lab.spec.emitters.find((x) => x.id === b.id);
        return !!e && e.z === b.z && e.w === b.w && e.pos[0] === b.pos[0] && e.pos[1] === b.pos[1];
      }) && lab.spec.emitters.length === base.length;
      if (!same) return { ok: false, status: "the sky must stay as it is, in 4D: find the shared slice, do not edit it" };
      const rd = ["E", "F"].map((id) => triangulate(lab, id));
      if (rd.some((r) => !r)) return { ok: false, status: "array listening…" };
      const ds = rd.map((r) => (r as NonNullable<typeof r>).fix.depth);
      const ok = rd.every((r, i) => (r as NonNullable<typeof r>).verdict === "flat" && ds[i] <= HEADING_TOL);
      return { ok, status: `E ${ds[0].toFixed(1)} · F ${ds[1].toFixed(1)} hidden units away · need both ≤ ${HEADING_TOL}` };
    },
  },
  {
    id: "order", name: "Out of Order",
    probeOnly: true,
    brief: "A well bends the echoes, so the probe hears the ring out of order. Move the probe until INVERSIONS reads 0. Leave the sky alone.",
    t: 80,
    world: orderWorld,
    check(lab) {
      if (packJson(roundWorld(lab.spec)) !== packJson(roundWorld(orderWorld()))) return { ok: false, status: "the sky was changed: only the probe may move" };
      const m = metrics(lab);
      return { ok: m.heard >= ORDER_HEARD && m.inversions === 0, status: `${m.inversions} inversion${m.inversions === 1 ? "" : "s"} · heard ${m.heard} · need 0 inversions among ≥ ${ORDER_HEARD} pulses` };
    },
  },
  {
    id: "shadow", name: "Shadow of the Well",
    probeOnly: true,
    brief: "R relays S's pulses, yet the probe hears R's effects before S's causes: a slow well hides S. Move the probe until CAUSE reads 0 reversed. Leave the sky alone.",
    t: 80,
    probe: { x: 86, y: 48 },
    world: shadowWorld,
    check(lab) {
      if (packJson(roundWorld(lab.spec)) !== packJson(roundWorld(shadowWorld()))) return { ok: false, status: "the sky was changed: only the probe may move" };
      const c = causalOrder(lab);
      return { ok: c.pairs >= CAUSE_PAIRS && c.reversed === 0, status: `${c.reversed} of ${c.pairs} effects heard before their cause${c.reversed ? ` · worst lead ${c.worst.toFixed(1)}s` : ""} · need 0 among ≥ ${CAUSE_PAIRS}` };
    },
  },
  {
    id: "court", name: "Hung Court",
    brief: "Three things are wrong here: the flux law runs away, A and B amplify each other in no time (a Zeno loop), and A sends out more energy than it takes in. Open the COURT (A) and bring the verdict to no principle broken. Keep all three taps, each at gain 0.25 or more.",
    t: 40,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [
        em({ id: "A", pos: [60, 30], period: 5, hue: 190, fb: { from: "B", delay: 0, gain: 1.1 } }),
        em({ id: "B", pos: [60, 30], hue: 40, fb: { from: "A", delay: 0, gain: 1.1 } }),
        em({ id: "C", pos: [25, 75], hue: 300, fb: { from: "A", delay: 1, gain: 0.9 } }),
      ],
      laws: { ...LAWFUL, dim: 3, gauss: "runaway" },
    }),
    check: (lab) => courtCheck(lab, 3),
  },
  {
    id: "measured", name: "Measured Flux",
    brief: "The instruments measured this source's flux and it falls as r^-3: that is data, not a knob. The declared DIM is wrong for it. Open the COURT (A) and make the universe consistent without touching SPREAD.",
    t: 40,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [em({ id: "A", pos: [30, 50], period: 4, hue: 190 })],
      laws: { ...LAWFUL, dim: 2, spread: MEASURED_N },
    }),
    check: (lab) => fluxCheck(lab, MEASURED_N, 0),
  },
  {
    id: "nearest", name: "Nearest Universe",
    brief: "The measured flux is r^-2.4, which no whole dimension balances. The Court will not pass it as it stands. Move to the closest consistent universe: change SPREAD and DIM until the Court is clean with a flux exponent within 0.45 of 2.4.",
    t: 40,
    world: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [em({ id: "A", pos: [30, 50], period: 4, hue: 190 })],
      laws: { ...LAWFUL, dim: 4, spread: NEAREST_N },
    }),
    check: (lab) => fluxCheck(lab, NEAREST_N, NEAREST_TOL),
  },
  {
    id: "memoryless", name: "Memoryless",
    brief: "Absorption here is measured at 0.03 per unit and that must stay. But the ABSORB law makes two short stretches absorb differently from one long one: the energy account depends on how the path is cut. Open the COURT (A) and make absorption additive without switching it off.",
    t: 40,
    world: () => ({
      v: 1, rootSpeed: 6,
      domains: [{ id: "m", parent: "root", origin: [55, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: null, changes: [] }],
      emitters: [em({ id: "A", pos: [15, 50], period: 4, hue: 190 })],
      laws: { ...LAWFUL, loss: MEMORY_LOSS, lossPow: 0.5 },
    }),
    check: (lab) => memoryCheck(lab, MEMORY_LOSS),
  },
  {
    id: "limit", name: "Speed Limit",
    brief: "The law of this universe: no signal outruns ×2 the root speed. The fast lane f does. Open the COURT (A) and bring it inside the limit. The limit is the law and stays; keep the lane (rate 1.2 or more) and keep local clocks.",
    t: 40,
    world: () => ({
      v: 1, rootSpeed: 6,
      domains: [{ id: "f", parent: "root", origin: [50, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 3, shearMin: null, changes: [] }],
      emitters: [em({ id: "A", pos: [15, 50], period: 4, hue: 190 }), em({ id: "B", pos: [85, 50], period: 5, hue: 40 })],
      laws: { ...LAWFUL, limit: LIMIT_LAW },
    }),
    check: (lab) => limitCheck(lab, LIMIT_LAW),
  },
  {
    id: "fidelity", name: "No Free Fidelity",
    brief: "Fidelity loss in the well is measured at 0.02 per unit and that must stay, as must the well. But the FADE law lets a channel gain fidelity just by being cut in two: information from nothing. Open the COURT (A) and make the information law additive without switching noise off.",
    t: 40,
    world: () => ({
      v: 1, rootSpeed: 6,
      domains: [{ id: "w", parent: "root", origin: [55, 50], scale: 1, extent: 18, echoSpeed: 6, rate: 1, shearMin: 0.3, changes: [] }],
      emitters: [em({ id: "A", pos: [15, 50], period: 4, hue: 190 })],
      laws: { ...LAWFUL, noise: FADE_NOISE, noisePow: 1.5 },
    }),
    check: (lab) => fadeCheck(lab, FADE_NOISE),
  },
  {
    id: "designer", name: "Design a Universe",
    brief: "Measurements are given and they are data, not knobs. Make the universe consistent without changing them. RESET draws a new universe.",
    briefFor: (seed) => designBrief(designOf(seed)),
    t: 40,
    world: (seed = 1) => designWorld(designOf(seed)),
    check: (lab, ctx) => designCheck(lab, designOf(ctx?.seed ?? 1)),
  },
  {
    id: "flatland", name: "Flatland Law",
    brief: "E hides off the plane, so this world has four axes. Its laws still claim DIM 2. Open the COURT (A) and make the laws honest; keep the hidden axes.",
    t: 40,
    world: flatlandWorld,
    check: (lab) => flatlandCheck(lab),
  },
  {
    id: "seam", name: "The Seam",
    brief: "A law change is measured: the dimension steps at a set time. Make the seam honest without changing the measurement.",
    briefFor: (seed) => seamBrief(seamOf(seed)),
    t: 40,
    world: (seed = 1) => seamWorld(seamOf(seed)),
    check: (lab, ctx) => seamCheck(lab, seamOf(ctx?.seed ?? 1)),
  },
  {
    id: "front", name: "The Front",
    brief: "A law change spreads from a point at a measured speed, under a measured speed limit.",
    briefFor: (seed) => frontBrief(frontOf(seed)),
    t: 40,
    world: (seed = 1) => frontWorld(frontOf(seed)),
    check: (lab, ctx) => frontCheck(lab, frontOf(ctx?.seed ?? 1)),
  },
  {
    id: "aftermath", name: "The Aftermath",
    brief: "The laws changed at a set time and nobody measured the new regime. Read THEN and AUDIT, then set THEN·DIM, THEN·GAUSS and JOIN.",
    briefFor: (seed) => aftermathBrief(aftermathOf(seed)),
    t: 30,
    world: (seed = 1) => aftermathWorld(aftermathOf(seed)),
    thenHidden: (seed) => aftermathHidden(aftermathOf(seed)),
    check: (lab, ctx) => aftermathCheck(lab, aftermathOf(ctx?.seed ?? 1), ctx?.post ?? null),
  },
  {
    id: "cold", name: "The Cold Aftermath",
    brief: "The laws changed at a set time and the new regime may absorb. Read THEN and AUDIT, then set THEN·DIM, ·GAUSS, ·LOSS and JOIN.",
    briefFor: (seed) => coldBrief(coldOf(seed)),
    t: 30,
    world: (seed = 1) => coldWorld(coldOf(seed)),
    thenHidden: (seed) => coldHidden(coldOf(seed)),
    check: (lab, ctx) => coldCheck(lab, coldOf(ctx?.seed ?? 1), ctx?.post ?? null),
  },
  {
    id: "hushed", name: "The Hushed Aftermath",
    brief: "The laws changed at a set time; the new regime may absorb and may scramble information in the well. Read THEN and AUDIT, then set all five knobs.",
    briefFor: (seed) => hushedBrief(hushedOf(seed)),
    t: 30,
    world: (seed = 1) => hushedWorld(hushedOf(seed)),
    thenHidden: (seed) => hushedHidden(hushedOf(seed)),
    check: (lab, ctx) => hushedCheck(lab, hushedOf(ctx?.seed ?? 1), ctx?.post ?? null),
  },
  {
    id: "long", name: "The Long Aftermath",
    brief: "The laws changed at a set time; the new regime may absorb and fade non-additively. Read THEN and AUDIT, then set all seven knobs.",
    briefFor: (seed) => longBrief(longOf(seed)),
    t: 30,
    world: (seed = 1) => longWorld(longOf(seed)),
    thenHidden: (seed) => longHidden(longOf(seed)),
    check: (lab, ctx) => longCheck(lab, longOf(ctx?.seed ?? 1), ctx?.post ?? null),
  },
  {
    id: "free", name: "The Free Aftermath",
    brief: "The laws changed at a set time and the new flux exponent is no longer tied to its dimension. Read THEN and AUDIT, then set THEN·DIM, THEN·SPREAD and JOIN.",
    briefFor: (seed) => freeBrief(freeOf(seed)),
    t: 30,
    world: (seed = 1) => freeWorld(freeOf(seed)),
    thenHidden: (seed) => freeHidden(freeOf(seed)),
    check: (lab, ctx) => freeCheck(lab, freeOf(ctx?.seed ?? 1), ctx?.post ?? null),
  },
];

/**
 * Seeded "design a consistent universe" family. A seed fixes a measured flux exponent (always) and 1-3 further
 * measurements, each paired with a broken law: ABSORB (loss measured), FADE (noise measured, in a well), LIMIT (a lane
 * too fast). About one seed in three measures a fractional flux that no whole dimension balances (nearest consistent
 * universe, as Trial 14). The repair is always: the whole DIM the flux points to, SPREAD AUTO or on its balancing value, additive laws, the lane slowed inside the limit.
 */
export interface Design {
  /** measured flux exponent; with `nearest` it is fractional (m + 0.4) and no whole dimension balances it */
  n: number; /** the one dimension the repair must reach (floor(n) + 1) */ goalDim: number; nearest?: boolean; startDim: number;
  loss: number; lossPow?: number;
  noise: number; noisePow?: number;
  limit?: number; laneRate: number;
}
export const DESIGN_LOSS = [0.01, 0.03, 0.1];
export const DESIGN_NOISE = [0.02, 0.06];
export const DESIGN_LIMITS = [1.5, 2, 4];
export const DESIGN_POWS = [0.5, 1.5, 2];

export function designOf(seed: number): Design {
  const r = rng(hashSeed("design", seed));
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const nearest = r() < 0.3;
  const m = 1 + Math.floor(r() * (nearest ? 4 : 5));
  const n = nearest ? m + 0.4 : m;
  const dims = [2, 3, 4, 5, 6].filter((d) => d !== m + 1);
  const d: Design = { n, goalDim: m + 1, startDim: pick(dims), loss: 0, noise: 0, laneRate: 1, ...(nearest ? { nearest } : {}) };
  const faults = ["absorb", "fade", "limit"].sort(() => r() - 0.5).slice(0, 1 + Math.floor(r() * 3));
  if (faults.includes("absorb")) { d.loss = pick(DESIGN_LOSS); d.lossPow = pick(DESIGN_POWS); }
  if (faults.includes("fade")) { d.noise = pick(DESIGN_NOISE); d.noisePow = pick(DESIGN_POWS); }
  if (faults.includes("limit")) { d.limit = pick(DESIGN_LIMITS); d.laneRate = Math.round(d.limit * 1.6 * 100) / 100; }
  return d;
}

export function designWorld(d: Design): WorldSpec {
  const domains: WorldSpec["domains"] = [];
  if (d.lossPow !== undefined) domains.push({ id: "m", parent: "root", origin: [30, 28], scale: 1, extent: 12, echoSpeed: 6, rate: 1, shearMin: null, changes: [] });
  if (d.noisePow !== undefined) domains.push({ id: "w", parent: "root", origin: [70, 28], scale: 1, extent: 12, echoSpeed: 6, rate: 1, shearMin: 0.3, changes: [] });
  if (d.limit !== undefined) domains.push({ id: "f", parent: "root", origin: [50, 74], scale: 1, extent: 14, echoSpeed: 6, rate: d.laneRate, shearMin: null, changes: [] });
  const laws: Laws = { ...LAWFUL, dim: d.startDim, spread: d.n };
  if (d.loss > 0) { laws.loss = d.loss; if (d.lossPow !== undefined) laws.lossPow = d.lossPow; }
  if (d.noise > 0) { laws.noise = d.noise; if (d.noisePow !== undefined) laws.noisePow = d.noisePow; }
  if (d.limit !== undefined) laws.limit = d.limit;
  return {
    v: 1, rootSpeed: 6, domains,
    emitters: [em({ id: "A", pos: [15, 50], period: 4, hue: 190 }), em({ id: "B", pos: [85, 50], period: 5, hue: 40 })],
    laws,
  };
}

export function designBrief(d: Design): string {
  const m = [d.nearest ? `flux r^-${d.n} (nearest whole D)` : `flux r^-${d.n}`];
  if (d.lossPow !== undefined) m.push(`absorption ${d.loss}`);
  if (d.noisePow !== undefined) m.push(`noise ${d.noise} in the well`);
  if (d.limit !== undefined) m.push(`speed limit ×${d.limit}`);
  return `Measured (fixed): ${m.join(" · ")}. Open the COURT (A): make it consistent.${d.limit !== undefined ? ` Keep lane f at ${LANE_MIN}+.` : ""}`;
}

/** Court clean with every measurement kept; the information principle must plainly hold when a fidelity law is measured. */
export function designCheck(lab: Lab, d: Design): TrialState {
  const laws = lawsOf(lab.spec);
  if (!d.nearest && laws.spread !== d.n) return { ok: false, status: `the measured flux law was changed: SPREAD must stay r^-${d.n}` };
  const eff = spreadExponent(laws);
  if (d.nearest && Math.abs(eff - d.n) > NEAREST_TOL + 1e-9) return { ok: false, status: `flux r^-${eff} is ${Math.abs(eff - d.n).toFixed(2)} from the measurement r^-${d.n} · allowed ${NEAREST_TOL.toFixed(2)}` };
  if (d.lossPow !== undefined && laws.loss < d.loss) return { ok: false, status: `LOSS is measured at ${d.loss}: keep it, fix the law instead` };
  if (d.noisePow !== undefined) {
    if (laws.noise < d.noise) return { ok: false, status: `NOISE is measured at ${d.noise}: keep it, fix the law instead` };
    if (!lab.spec.domains.some((x) => x.id === "w" && x.shearMin !== null)) return { ok: false, status: "keep the well: the noise lives in it" };
  }
  if (d.limit !== undefined) {
    if (laws.limit !== d.limit) return { ok: false, status: `the speed limit is the law: ×${d.limit} stays` };
    if (laws.time !== "local") return { ok: false, status: "keep the lane's own clock: TIME must stay LOCAL" };
    const f = lab.spec.domains.find((x) => x.id === "f");
    if (!f || f.rate < LANE_MIN) return { ok: false, status: `keep the fast lane: rate ${LANE_MIN} or more` };
  }
  const j = court(lab);
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  if (!j.clean) return { ok: false, status: `✗ ${bad.join(" + ")} broken · need none` };
  if (d.noisePow !== undefined && j.findings.find((x) => x.id === "info")?.verdict !== "holds") return { ok: false, status: "△ cutting a channel still changes its fidelity: make FADE additive" };
  return { ok: true, status: `✓ court: consistent universe D${laws.dim}·r^-${eff}` };
}

export const FADE_NOISE = 0.02;

/** Court clean with the INFO principle plainly holding (additive fidelity); the well and the measured noise stay (the shortcuts the trial refuses). */
export function fadeCheck(lab: Lab, minNoise: number): TrialState {
  const laws = lawsOf(lab.spec);
  if (laws.noise < minNoise) return { ok: false, status: `NOISE is measured at ${minNoise}: keep it, fix the law instead` };
  if (!lab.spec.domains.some((d) => d.shearMin !== null)) return { ok: false, status: "keep the well: the noise lives in it" };
  const j = court(lab);
  const info = j.findings.find((x) => x.id === "info");
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  if (!j.clean) return { ok: false, status: `✗ ${bad.join(" + ")} broken · need none` };
  if (info && info.verdict !== "holds") return { ok: false, status: "△ cutting a channel still changes its fidelity: make FADE additive" };
  return { ok: true, status: `✓ court: additive information (${laws.noisePow === undefined ? "linear" : `FADE ${laws.noisePow}`}) at noise ${laws.noise}` };
}

export const MEMORY_LOSS = 0.03;
export const LIMIT_LAW = 2;
export const LANE_MIN = 1.2;

/** Court clean, absorption still measured (switching LOSS off is the shortcut the trial refuses). */
export function memoryCheck(lab: Lab, minLoss: number): TrialState {
  const laws = lawsOf(lab.spec);
  if (laws.loss < minLoss) return { ok: false, status: `LOSS is measured at ${minLoss}: keep it, fix the law instead` };
  const j = court(lab);
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  return { ok: j.clean, status: j.clean ? `✓ court: additive absorption (${laws.lossPow === undefined ? "linear" : `ABSORB ${laws.lossPow}`}) at loss ${laws.loss}` : `✗ ${bad.join(" + ")} broken · need none` };
}

/** Court clean, the limit unchanged, the lane kept and clocks local (lowering the lane's rate is the repair). */
export function limitCheck(lab: Lab, limit: number): TrialState {
  const laws = lawsOf(lab.spec);
  if (laws.limit !== limit) return { ok: false, status: `the speed limit is the law: ×${limit} stays` };
  if (laws.time !== "local") return { ok: false, status: "keep the lane's own clock: TIME must stay LOCAL" };
  const f = lab.spec.domains.find((d) => d.id === "f");
  if (!f || f.rate < LANE_MIN) return { ok: false, status: `keep the fast lane: rate ${LANE_MIN} or more` };
  const j = court(lab);
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  return { ok: j.clean, status: j.clean ? `✓ court: fastest ×${(fastestEver(lab).v / lab.spec.rootSpeed).toFixed(2)} within ×${limit}` : `✗ ${bad.join(" + ")} broken · need none` };
}

/** Measured flux exponents of the two Free-Law trials; Measured Flux locks it, Nearest Universe allows a tolerance. */
export const MEASURED_N = 3;
export const NEAREST_N = 2.4;
export const NEAREST_TOL = 0.45;

/** Court clean AND the world's effective flux exponent within `tol` of the measurement (tol 0 = the law itself is locked). */
export function fluxCheck(lab: Lab, measured: number, tol: number): TrialState {
  const laws = lawsOf(lab.spec);
  const n = spreadExponent(laws);
  if (tol === 0 && laws.spread !== measured) return { ok: false, status: `the measured flux law was changed: SPREAD must stay r^-${measured}` };
  if (Math.abs(n - measured) > tol + 1e-9) return { ok: false, status: `flux r^-${n} is ${Math.abs(n - measured).toFixed(2)} from the measurement r^-${measured} · allowed ${tol.toFixed(2)}` };
  const j = court(lab);
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  return { ok: j.clean, status: j.clean ? `✓ court: consistent universe D${laws.dim}·r^-${n}` : `✗ ${bad.join(" + ")} broken · need none` };
}

/** Cause-effect pairs the probe must have heard (12 s window) for "causal order holds" to mean something. */
export const CAUSE_PAIRS = 3;

/**
 * S pulses every 4 s; R (50,10) relays each pulse 1 s after hearing it. A deep shear well sits on the chord from S to the
 * east side of the map, so there S's own pulse crawls through the well while the relayed one takes the open detour: the
 * effect arrives up to ~7 s BEFORE its cause. West and north of the well the order is lawful.
 */
function shadowWorld(): WorldSpec {
  return {
    v: 1, rootSpeed: 6,
    domains: [{ id: "w", parent: "root", origin: [50, 50], scale: 1, extent: 20, echoSpeed: 6, rate: 1, shearMin: 0.05, changes: [] }],
    emitters: [
      em({ id: "S", pos: [12, 50], period: 4, phase: 0.5, hue: 190 }),
      em({ id: "R", pos: [50, 10], period: 4, hue: 40, relay: { from: "S", delay: 1 } }),
    ],
  };
}

/** Pulses the probe must have heard (in the 12 s window) for "in order" to mean something. */
export const ORDER_HEARD = 6;

/** Four emitters on a ring of radius 28 around (62, 40) with distinct periods, plus a well that shifts the sweet spot off the ring's centre. */
function orderWorld(): WorldSpec {
  const ring = (i: number): [number, number] => [62 + 28 * Math.cos(0.5 + (Math.PI / 2) * i), 40 + 28 * Math.sin(0.5 + (Math.PI / 2) * i)];
  return {
    v: 1, rootSpeed: 6,
    domains: [{ id: "w", parent: "root", origin: [44, 50], scale: 1, extent: 12, echoSpeed: 6, rate: 1, shearMin: 0.35, changes: [] }],
    emitters: ["A", "B", "C", "D"].map((id, i) => em({ id, pos: ring(i), period: [4.3, 4.7, 5.1, 5.5][i], phase: [0.4, 1.1, 1.8, 2.6][i], hue: [190, 40, 300, 130][i] })),
  };
}

/** 4D, empty sky: E and F sit at the same hidden address (z 12, w -8); decoy G has the same hidden norm (z -8, w 12). */
function commonWorld(): WorldSpec {
  return {
    v: 1, rootSpeed: 6, bulk: true, bulk2: true, domains: [], laws: { ...LAWFUL, dim: 4 },
    emitters: [
      em({ id: "E", pos: [25, 30], period: 4, z: 12, w: -8, hue: 190 }),
      em({ id: "F", pos: [75, 35], period: 5, z: 12, w: -8, hue: 40 }),
      em({ id: "G", pos: [50, 82], period: 4.5, z: -8, w: 12, hue: 300 }),
    ],
  };
}

/** The probe must read this close (hidden units) to E's slice. Probe steps are 4, so the target lies on the step grid. */
export const HEADING_TOL = 1.5;

/** 4D, empty sky: E hides at z=12, w=-8 (norm 14.4). A plane array reads only the norm; the lifted arrays give the signed heading. */
function headingWorld(): WorldSpec {
  return {
    v: 1, rootSpeed: 6, bulk: true, bulk2: true, domains: [], laws: { ...LAWFUL, dim: 4 },
    emitters: [em({ id: "E", pos: [30, 30], period: 4, z: 12, w: -8 })],
  };
}

/** Bulk world: E hides 9 above the plane; a shear well sits between it and the default probe, plus a fast lane. */
function sightlineWorld(): WorldSpec {
  return {
    v: 1, rootSpeed: 6, bulk: true, laws: { ...LAWFUL, dim: 3 },
    domains: [
      { id: "w", parent: "root", origin: [46, 44], scale: 1, extent: 15, echoSpeed: 6, rate: 1, shearMin: 0.2, changes: [] },
      { id: "f", parent: "root", origin: [76, 74], scale: 1, extent: 12, echoSpeed: 6, rate: 3, shearMin: null, changes: [] },
    ],
    emitters: [em({ id: "E", pos: [20, 25], period: 4, z: 9 })],
  };
}

/** 4D world whose laws declare a 2D space: Gauss balances at D2 on its own, so only the geometry can condemn it. */
function flatlandWorld(): WorldSpec {
  return {
    v: 1, rootSpeed: 6, bulk: true, bulk2: true, domains: [],
    emitters: [
      em({ id: "E", pos: [30, 35], period: 4, z: 10, w: -6, hue: 190 }),
      em({ id: "F", pos: [75, 60], period: 5, hue: 40 }),
    ],
  };
}

/** The hidden axes and E's hidden address stay; the Court must be clean (DIM 4 to 6 pass). */
export function flatlandCheck(lab: Lab): TrialState {
  const e = lab.spec.emitters.find((x) => x.id === "E");
  if (!lab.spec.bulk || !lab.spec.bulk2) return { ok: false, status: "keep the hidden axes: the world has four" };
  if (!e || e.z !== 10 || e.w !== -6) return { ok: false, status: "E must keep its hidden address (z 10, w -6)" };
  const j = court(lab);
  if (!j.clean) return { ok: false, status: `✗ ${j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase()).join(" + ")} broken · need none` };
  return { ok: true, status: `✓ court: D${lawsOf(lab.spec).dim} holds a four-axis world` };
}

/** Seeded hidden laws: all six vary (only the path law stays straight). Always at least 3 deviations from lawful. */
export function hiddenLaws(seed: number): Laws {
  const r = rng(seed * 2654435761 + 12345);
  for (let i = 0; i < 50; i++) {
    const L: Laws = {
      ...LAWFUL,
      time: r() < 0.5 ? "local" : "global",
      medium: r() < 0.5 ? "strata" : "uniform",
      noise: NOISE_STEPS[Math.floor(r() * NOISE_STEPS.length)],
      dim: 2 + Math.floor(r() * 4),
      loss: LOSS_STEPS[Math.floor(r() * LOSS_STEPS.length)],
      gauss: (["holds", "leaky", "runaway"] as const)[Math.floor(r() * 3)],
    };
    const dev = (L.time !== LAWFUL.time ? 1 : 0) + (L.medium !== LAWFUL.medium ? 1 : 0) + (L.dim !== LAWFUL.dim ? 1 : 0)
      + (L.loss !== LAWFUL.loss ? 1 : 0) + (L.noise !== LAWFUL.noise ? 1 : 0) + (L.gauss !== LAWFUL.gauss ? 1 : 0);
    if (dev >= 3) return L;
  }
  return { ...LAWFUL, dim: 4, gauss: "leaky" };
}

/** The Court's verdict as a trial/goal state: no principle broken, no tap removed or silenced. */
export const COURT_MIN_GAIN = 0.25;
export function courtCheck(lab: Lab, taps: number): TrialState {
  const t = lab.spec.emitters.filter((e) => e.fb);
  if (t.length < taps) return { ok: false, status: "a tap was removed: keep them all" };
  if (t.some((e) => (e.fb?.gain ?? 0) < COURT_MIN_GAIN)) return { ok: false, status: `no tap may be silenced: gain ≥ ${COURT_MIN_GAIN.toFixed(2)}` };
  const j = court(lab);
  const bad = j.findings.filter((f) => f.verdict === "violated").map((f) => f.id.toUpperCase());
  return { ok: j.clean, status: j.clean ? `✓ court: no principle broken · ${j.permits} permitted` : `✗ ${bad.join(" + ")} broken · need none` };
}


/**
 * Seeded epoch family. A seed fixes a MEASURED law change: before time `t` the world has `a` dimensions, after it `b`
 * (b != a, both measured and locked), and the seam is joined flux-continuously, so the energy in flight jumps. About
 * 60% of seeds also break the new regime's Gauss law. Repair: JOIN ENERGY (energy continuous) and, when it is broken,
 * THEN·GAUSS back to holds. The change itself, its time and both dimensions are data, not knobs.
 */
export interface Seam { a: number; b: number; t: number; gauss: Laws["gauss"] }

export function seamOf(seed: number): Seam {
  const r = rng(hashSeed("seam", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 30 + 10 * Math.floor(r() * 8);
  const g = r();
  return { a, b, t, gauss: g < 0.4 ? "holds" : g < 0.7 ? "leaky" : "runaway" };
}

export function seamWorld(s: Seam): WorldSpec {
  return {
    v: 1, rootSpeed: 6, domains: [],
    emitters: [em({ id: "E", pos: [20, 50], period: 4, hue: 190 }), em({ id: "F", pos: [78, 30], period: 5.5, phase: 1.2, hue: 40 })],
    laws: { ...LAWFUL, dim: s.a },
    epoch: { t: s.t, join: "flux", post: fluxPart({ ...LAWFUL, dim: s.b, gauss: s.gauss }) },
  };
}

export const seamBrief = (s: Seam): string =>
  `Measured: D${s.a} until t ${s.t}, D${s.b} after. Dimensions and time are data. In the COURT (A) make the join and the new regime break no principle.`;

/** The seam stays exactly as measured (time, both dimensions) and the Court must be clean. */
export function seamCheck(lab: Lab, s: Seam): TrialState {
  const ep = lab.spec.epoch;
  if (!ep) return { ok: false, status: "the seam is gone: it was measured, keep it" };
  const base = lawsOf(lab.spec);
  if (base.dim !== s.a || ep.post.dim !== s.b || Math.round(ep.t) !== s.t) return { ok: false, status: `the measurement changed: D${s.a} → D${s.b} at t ${s.t} must stay` };
  const j = court(lab);
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  return { ok: j.clean, status: j.clean ? `✓ court: D${s.a}→D${s.b} at t ${s.t} is a consistent seam` : `✗ ${bad.join(" + ")} broken · need none` };
}


/**
 * Seeded front family. A seed fixes a MEASURED law change that spreads from a point at a finite speed (D a -> D b at
 * time t, energy-continuous join, so the accounting is honest), a MEASURED speed limit L (x1, x2 or x4 of root) and a
 * MEASURED lower bound vmin on how fast the front was clocked. The front is drawn over the limit, so the Court's MEDIUM
 * principle condemns it. The only knob is the front's speed (FRONT); it cycles x0.5 .. x8 and is never removed. The
 * repair is exactly the speeds in [vmin, L]: slower than vmin contradicts the data, faster than L outruns every signal.
 * Honest scope: the ceiling is the model's own bookkeeping, not relativity; the origin, time, dimensions, join and
 * limit are data.
 */
export interface Front { a: number; b: number; t: number; x: number; y: number; limit: number; vmin: number; v0: number }

export function frontOf(seed: number): Front {
  const r = rng(hashSeed("front", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 30 + 10 * Math.floor(r() * 8);
  const x = 15 + Math.floor(r() * 71), y = 15 + Math.floor(r() * 71);
  const limit = [1, 2, 4][Math.floor(r() * 3)];
  const under = FRONT_STEPS.filter((m) => m <= limit && (limit === 4 ? m >= 1 : true));
  const vmin = under[Math.floor(r() * under.length)];
  const over = FRONT_STEPS.filter((m) => m > limit);
  const v0 = over[Math.floor(r() * over.length)];
  return { a, b, t, x, y, limit, vmin, v0 };
}

export function frontWorld(f: Front): WorldSpec {
  return {
    v: 1, rootSpeed: 6, domains: [],
    emitters: [em({ id: "E", pos: [20, 50], period: 4, hue: 190 }), em({ id: "F", pos: [78, 30], period: 5.5, phase: 1.2, hue: 40 })],
    laws: { ...LAWFUL, dim: f.a, limit: f.limit },
    epoch: { t: f.t, join: "energy", post: fluxPart({ ...LAWFUL, dim: f.b }), front: { x: f.x, y: f.y, speed: 6 * f.v0 } },
  };
}

export const frontBrief = (f: Front): string =>
  `Measured: D${f.a}→D${f.b} spreads from (${f.x},${f.y}) at t ${f.t}; limit ×${f.limit}; the front was clocked at least ×${f.vmin}. Only FRONT is a knob. Make the COURT (A) clean.`;

/** Everything measured stays; the front must keep at least the clocked speed; then only the Court decides. */
export function frontCheck(lab: Lab, f: Front): TrialState {
  const ep = lab.spec.epoch;
  if (!ep) return { ok: false, status: "the change is gone: it was measured, keep it" };
  const base = lawsOf(lab.spec);
  if (base.dim !== f.a || ep.post.dim !== f.b || Math.round(ep.t) !== f.t || ep.join !== "energy" || base.limit !== f.limit) {
    return { ok: false, status: `the measurement changed: D${f.a}→D${f.b} at t ${f.t}, limit ×${f.limit} must stay` };
  }
  if (!ep.front) return { ok: false, status: `the front is gone: it was clocked at least ×${f.vmin}` };
  if (Math.abs(ep.front.x - f.x) > 0.05 || Math.abs(ep.front.y - f.y) > 0.05) return { ok: false, status: `the origin (${f.x},${f.y}) was measured: keep it` };
  const mult = ep.front.speed / lab.spec.rootSpeed;
  if (mult < f.vmin * (1 - 1e-9)) return { ok: false, status: `✗ front ×${+mult.toFixed(2)} is slower than the clocked ×${f.vmin}` };
  const j = court(lab);
  const bad = j.findings.filter((x) => x.verdict === "violated").map((x) => x.id.toUpperCase());
  return { ok: j.clean, status: j.clean ? `✓ court: front ×${+mult.toFixed(2)} sits between ×${f.vmin} and the limit ×${f.limit}` : `✗ ${bad.join(" + ")} broken · need none` };
}


/**
 * Seeded unknown-aftermath family. Before time `t` the world has `a` dimensions (declared); after it the laws are
 * UNKNOWN: `b` dimensions (b != a), any Gauss law, and either join. Nothing is told. The instruments measure it:
 *  - the THEN line fits the flux exponent of the regime after the change (it fits n, so it names the pairs that spread that way);
 *  - AUDIT on a pulse launched after t says conserved / created / destroyed, which fixes the Gauss law, and so the dimension from n;
 *  - AUDIT on a pulse launched just before t and still expanding at t shows `epoch ... flux +x%` or `energy`, which fixes the join.
 * The change time is chosen so that E's pulse launched 2 s before it is the latest one at t+1, far from the probe, so the join
 * is readable right after the change. The knobs turn the GUESS (the world is never touched); the trial is solved when the
 * guess equals the truth, held for a moment. Join is only identifiable because b != a (a flux join across equal dimensions is a no-op).
 */
export interface Aftermath { a: number; b: number; t: number; gauss: Laws["gauss"]; join: Join }

export function aftermathOf(seed: number): Aftermath {
  const r = rng(hashSeed("aftermath", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 4 * (8 + Math.floor(r() * 16)) + 2;
  const g = r();
  return { a, b, t, gauss: g < 0.34 ? "holds" : g < 0.67 ? "leaky" : "runaway", join: r() < 0.5 ? "flux" : "energy" };
}

export function aftermathWorld(s: Aftermath): WorldSpec {
  return {
    v: 1, rootSpeed: 6, domains: [],
    emitters: [em({ id: "E", pos: [20, 50], period: 4, hue: 190 }), em({ id: "F", pos: [78, 30], period: 5.5, phase: 1.2, hue: 40 })],
    laws: { ...LAWFUL, dim: s.a },
    epoch: { t: s.t, join: s.join, post: fluxPart({ ...LAWFUL, dim: s.b, gauss: s.gauss }) },
  };
}

export const aftermathHidden = (s: Aftermath): PostGuess => ({ dim: s.b, gauss: s.gauss, join: s.join });
/** where the post guess starts: the old dimension, a balanced law, an energy join (never the answer: b != a) */
export const aftermathStart = (a: number): PostGuess => ({ dim: a, gauss: "holds", join: "energy" });

export const aftermathBrief = (s: Aftermath): string =>
  `D${s.a} until t ${s.t}; the law after it is unknown. Read THEN (fit), and AUDIT just after t (join) and later (law). Set THEN·DIM, ·GAUSS, JOIN.`;

export function aftermathCheck(lab: Lab, s: Aftermath, guess: PostGuess | null): TrialState {
  const ep = lab.spec.epoch;
  if (!ep || lawsOf(lab.spec).dim !== s.a || Math.round(ep.t) !== s.t) return { ok: false, status: "the world is not the one measured" };
  const g = guess ?? aftermathStart(s.a);
  const tag = `D${g.dim}·${g.gauss}·${g.join} join`;
  const truth = aftermathHidden(s);
  const ok = g.dim === truth.dim && g.gauss === truth.gauss && g.join === truth.join;
  return { ok, status: ok ? `✓ ${tag}: the aftermath reads exactly so` : `✗ guess ${tag} · measure, then set the knobs` };
}

/**
 * Trial 23 "The Cold Aftermath": the Aftermath plus a fourth hidden number. The world carries one open domain (rate 1, so no
 * arrival time moves), and the regime after the change may ABSORB energy inside it (LOSS 0, 0.01, 0.03 or 0.1 per unit length).
 * The THEN line already fits the absorption of the regime after the change (`absorbs x/len`); with it, the flux exponent, the
 * AUDIT verdict and the join, all four hidden numbers are measurable. The knob THEN·LOSS turns the guess.
 */
export interface Cold extends Aftermath { loss: number }

export function coldOf(seed: number): Cold {
  const r = rng(hashSeed("cold", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 4 * (8 + Math.floor(r() * 16)) + 2;
  const g = r();
  const join: Join = r() < 0.5 ? "flux" : "energy";
  return { a, b, t, gauss: g < 0.34 ? "holds" : g < 0.67 ? "leaky" : "runaway", join, loss: LOSS_STEPS[Math.floor(r() * LOSS_STEPS.length)] };
}

export function coldWorld(s: Cold): WorldSpec {
  const w = aftermathWorld(s);
  return {
    ...w,
    domains: [{ id: "d1", parent: "root", origin: [50, 50], scale: 1, extent: 26, echoSpeed: 6, rate: 1, shearMin: null, changes: [] }],
    epoch: { t: s.t, join: s.join, post: fluxPart({ ...LAWFUL, dim: s.b, gauss: s.gauss, loss: s.loss }) },
  };
}

export const coldHidden = (s: Cold): PostGuess => ({ ...aftermathHidden(s), loss: s.loss });
export const coldStart = (a: number): PostGuess => ({ ...aftermathStart(a), loss: 0 });

export const coldBrief = (s: Cold): string =>
  `D${s.a} until t ${s.t}; the law after it is unknown and may absorb. Read THEN (fit) and AUDIT. Set THEN·DIM, ·GAUSS, ·LOSS and JOIN.`;

export function coldCheck(lab: Lab, s: Cold, guess: PostGuess | null): TrialState {
  const ep = lab.spec.epoch;
  if (!ep || lawsOf(lab.spec).dim !== s.a || Math.round(ep.t) !== s.t) return { ok: false, status: "the world is not the one measured" };
  const g = guess ?? coldStart(s.a);
  const loss = g.loss ?? 0;
  const tag = `D${g.dim}·${g.gauss}·loss ${loss}·${g.join} join`;
  const truth = coldHidden(s);
  const ok = g.dim === truth.dim && g.gauss === truth.gauss && g.join === truth.join && Math.abs(loss - s.loss) < 1e-9;
  return { ok, status: ok ? `✓ ${tag}: the aftermath reads exactly so` : `✗ guess ${tag} · measure, then set the knobs` };
}

/**
 * Trial 24 "The Hushed Aftermath": the Cold Aftermath plus a fifth hidden number, the information loss per unit length inside the
 * shear well AFTER the change (NOISE 0, 0.02 or 0.06). The world adds one well `w` on the chord east of E, so pulses cross it and the
 * fidelity they keep is measurable; the THEN line reports it (`fades x/len`) next to the flux exponent and the absorption of the new
 * regime. With AUDIT (Gauss law, join) all five hidden numbers are measurable. Own hash stream "hushed". Honest scope: the new
 * regime's absorption and fade are additive (ABSORB, FADE exponents stay at 1); the knob THEN·NOISE turns the guess.
 */
export interface Hushed extends Cold { noise: number }

export function hushedOf(seed: number): Hushed {
  const r = rng(hashSeed("hushed", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 4 * (8 + Math.floor(r() * 16)) + 2;
  const g = r();
  const join: Join = r() < 0.5 ? "flux" : "energy";
  const loss = LOSS_STEPS[Math.floor(r() * LOSS_STEPS.length)];
  const noise = NOISE_STEPS[Math.floor(r() * NOISE_STEPS.length)];
  return { a, b, t, gauss: g < 0.34 ? "holds" : g < 0.67 ? "leaky" : "runaway", join, loss, noise };
}

export function hushedWorld(s: Hushed): WorldSpec {
  const w = coldWorld(s);
  return {
    ...w,
    domains: [...w.domains, { id: "w", parent: "root", origin: [46, 50], scale: 1, extent: 14, echoSpeed: 6, rate: 1, shearMin: 0.5, changes: [] }],
    epoch: { t: s.t, join: s.join, post: fluxPart({ ...LAWFUL, dim: s.b, gauss: s.gauss, loss: s.loss, noise: s.noise }) },
  };
}

export const hushedHidden = (s: Hushed): PostGuess => ({ ...coldHidden(s), noise: s.noise });
export const hushedStart = (a: number): PostGuess => ({ ...coldStart(a), noise: 0 });

export const hushedBrief = (s: Hushed): string =>
  `D${s.a} until t ${s.t}; the law after it is unknown: it may absorb and fade. Read THEN and AUDIT. Set THEN·DIM, ·GAUSS, ·LOSS, ·NOISE, JOIN.`;

export function hushedCheck(lab: Lab, s: Hushed, guess: PostGuess | null): TrialState {
  const ep = lab.spec.epoch;
  if (!ep || lawsOf(lab.spec).dim !== s.a || Math.round(ep.t) !== s.t) return { ok: false, status: "the world is not the one measured" };
  const g = guess ?? hushedStart(s.a);
  const loss = g.loss ?? 0, noise = g.noise ?? 0;
  const tag = `D${g.dim}·${g.gauss}·loss ${loss}·noise ${noise}·${g.join} join`;
  const truth = hushedHidden(s);
  const ok = g.dim === truth.dim && g.gauss === truth.gauss && g.join === truth.join && Math.abs(loss - s.loss) < 1e-9 && Math.abs(noise - s.noise) < 1e-9;
  return { ok, status: ok ? `✓ ${tag}: the aftermath reads exactly so` : `✗ guess ${tag} · measure, then set the knobs` };
}

/**
 * Trial 25 "The Long Aftermath": the Hushed Aftermath plus two more hidden numbers, the LENGTH EXPONENTS of the new regime's
 * absorption (a stretch of length x passes exp(-loss x^p)) and of its information loss (fidelity exp(-noise x^q)). Seven numbers
 * are hidden: dimension, Gauss law, join, loss, noise, p and q. The THEN line already fits both exponents of the regime after the
 * change (`absorbs 0.030/len^1.5`, `fades 0.020^2`), so no new instrument is needed; but an exponent can only be measured when
 * there is something to measure, so here the new regime ALWAYS absorbs (loss 0.01, 0.03 or 0.1) and ALWAYS fades (noise 0.02 or
 * 0.06). Exponents are drawn from LINEAR, 0.5, 1.5, 2. Own hash stream "long". Honest scope: still the model's own bookkeeping.
 */
export interface Long extends Hushed { lossPow: number; noisePow: number }

export const POW_CHOICES = [1, ...LOSSPOW_STEPS];

export function longOf(seed: number): Long {
  const r = rng(hashSeed("long", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 4 * (8 + Math.floor(r() * 16)) + 2;
  const g = r();
  const join: Join = r() < 0.5 ? "flux" : "energy";
  const loss = LOSS_STEPS[1 + Math.floor(r() * (LOSS_STEPS.length - 1))];
  const noise = NOISE_STEPS[1 + Math.floor(r() * (NOISE_STEPS.length - 1))];
  let lossPow = POW_CHOICES[Math.floor(r() * POW_CHOICES.length)];
  const noisePow = POW_CHOICES[Math.floor(r() * POW_CHOICES.length)];
  // loss 0.1 with exponent 2 absorbs the whole pulse on the default chord (e^-39): AUDIT could no longer tell a Gauss law, so that pair is not drawn
  if (loss === LOSS_STEPS[3] && lossPow === 2) lossPow = 1.5;
  return { a, b, t, gauss: g < 0.34 ? "holds" : g < 0.67 ? "leaky" : "runaway", join, loss, noise, lossPow, noisePow };
}

export function longWorld(s: Long): WorldSpec {
  const w = hushedWorld(s);
  return {
    ...w,
    epoch: {
      t: s.t, join: s.join,
      post: fluxPart({ ...LAWFUL, dim: s.b, gauss: s.gauss, loss: s.loss, noise: s.noise, ...(s.lossPow !== 1 ? { lossPow: s.lossPow } : {}), ...(s.noisePow !== 1 ? { noisePow: s.noisePow } : {}) }),
    },
  };
}

export const longHidden = (s: Long): PostGuess => ({ ...hushedHidden(s), lossPow: s.lossPow, noisePow: s.noisePow });
export const longStart = (a: number): PostGuess => ({ ...hushedStart(a), lossPow: 1, noisePow: 1 });

export const longBrief = (s: Long): string =>
  `D${s.a} until t ${s.t}; the new law is unknown and may bend with length. Read THEN and AUDIT. Set all seven.`;

export function longCheck(lab: Lab, s: Long, guess: PostGuess | null): TrialState {
  const ep = lab.spec.epoch;
  if (!ep || lawsOf(lab.spec).dim !== s.a || Math.round(ep.t) !== s.t) return { ok: false, status: "the world is not the one measured" };
  const g = guess ?? longStart(s.a);
  const loss = g.loss ?? 0, noise = g.noise ?? 0, lp = g.lossPow ?? 1, np = g.noisePow ?? 1;
  const tag = `D${g.dim}·${g.gauss}·loss ${loss}${lp === 1 ? "" : `^${lp}`}·noise ${noise}${np === 1 ? "" : `^${np}`}·${g.join} join`;
  const truth = longHidden(s);
  const ok = g.dim === truth.dim && g.gauss === truth.gauss && g.join === truth.join && Math.abs(loss - s.loss) < 1e-9 && Math.abs(noise - s.noise) < 1e-9
    && Math.abs(lp - s.lossPow) < 1e-9 && Math.abs(np - s.noisePow) < 1e-9;
  return { ok, status: ok ? `✓ ${tag}: the aftermath reads exactly so` : `✗ guess ${tag} · measure, then set the knobs` };
}

/**
 * Trial 26 "The Free Aftermath": after the change the flux exponent is a number of its own (`Laws.spread`), no longer derived from
 * the dimension and a Gauss law. Three numbers are hidden: the new dimension b, the new spread exponent n, and the join. There is
 * no Gauss knob: the Gauss law is whatever the pair (b, n) implies. The THEN line fits n (`r^-n`, exact); it also lists the whole
 * (dimension, law) pairs that spread that way, which for a free n are mostly decoys. AUDIT on a pulse launched after the change
 * reports the energy residual, rel = r^(b - 1 - n) - 1, which fixes b once n is known (conserved only when n = b - 1). The pairs are
 * drawn so |b - 1 - n| <= 1.5: beyond that a destroyed pulse reads -100.0% and the dimension could not be told. Join as in Trial 22.
 * Own hash stream "free". Honest scope: the model's own bookkeeping, loss and noise stay zero, one epoch.
 */
export interface Free { a: number; b: number; t: number; spread: number; join: Join }

export function freeOf(seed: number): Free {
  const r = rng(hashSeed("free", seed));
  const a = 2 + Math.floor(r() * 3);
  const others = [2, 3, 4, 5].filter((d) => d !== a);
  const b = others[Math.floor(r() * others.length)];
  const t = 4 * (8 + Math.floor(r() * 16)) + 2;
  const join: Join = r() < 0.5 ? "flux" : "energy";
  const ns = SPREAD_STEPS.filter((n) => Math.abs(b - 1 - n) <= 1.5);
  return { a, b, t, spread: ns[Math.floor(r() * ns.length)], join };
}

export function freeWorld(s: Free): WorldSpec {
  const w = aftermathWorld({ a: s.a, b: s.b, t: s.t, gauss: "holds", join: s.join });
  return { ...w, epoch: { t: s.t, join: s.join, post: fluxPart({ ...LAWFUL, dim: s.b, spread: s.spread }) } };
}

export const freeHidden = (s: Free): PostGuess => ({ dim: s.b, gauss: "holds", join: s.join, spread: s.spread });
/** the guess starts on the old, balanced law: never the answer, because b != a */
export const freeStart = (a: number): PostGuess => ({ dim: a, gauss: "holds", join: "energy", spread: a - 1 });

export const freeBrief = (s: Free): string =>
  `D${s.a} until t ${s.t}; the new flux exponent is free of dimension. Read THEN and AUDIT. Set DIM, SPREAD, JOIN.`;

export function freeCheck(lab: Lab, s: Free, guess: PostGuess | null): TrialState {
  const ep = lab.spec.epoch;
  if (!ep || lawsOf(lab.spec).dim !== s.a || Math.round(ep.t) !== s.t) return { ok: false, status: "the world is not the one measured" };
  const g = guess ?? freeStart(s.a);
  const n = g.spread ?? s.a - 1;
  const tag = `D${g.dim}·spread ${n}·${g.join} join`;
  const ok = g.dim === s.b && Math.abs(n - s.spread) < 1e-9 && g.join === s.join;
  return { ok, status: ok ? `✓ ${tag}: the aftermath reads exactly so` : `✗ guess ${tag} · measure, then set the knobs` };
}

export function judgeTrial(trial: Trial, lab: Lab, ctx?: TrialCtx): TrialState {
  if (!trial.probeOnly || lab.t === trial.t) return trial.check(lab, ctx);
  const now = lab.t;
  lab.t = trial.t;
  settleBent(lab);
  const r = trial.check(lab, ctx);
  lab.t = now;
  return { ...r, status: `at t ${trial.t}: ${r.status}` };
}
