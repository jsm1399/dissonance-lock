// THEIR GALAXY: change what holds a galaxy together, watch it turn, and check it against two real galaxies:
// the Milky Way (below) and DDO 154, a small galaxy that is mostly gas (dwarf.ts). every.ts holds 147 more at once.
// Measured speeds: Eilers, Hogg, Rix & Ness 2019, ApJ 871, 120 (arXiv 1810.09466), Table 1 and fit eq. 7.
// Visible mass, two published models (as set out by de Salas et al. 2019, arXiv 1906.06133):
//   HEAVY = Pouliasis et al. 2017 model I (the one Eilers used); LIGHT = their B2 (Misiriotis 2006 disks and gas).
// Dark halos (NFW): HEAVY from Eilers sec. 5.3; LIGHT from de Salas table 3 (0.376 GeV/cm³ at the Sun, rs 11 kpc).
// Changed law: g = gN / (1 − exp(−√(gN/g†))), g† = 1.20e-10 m/s², McGaugh, Lelli & Schombert 2016 (153 other galaxies).

import { openEvery } from "./every.js";
import { ROWS, seen as dwarfSeen, clocked, halo as dwarfHalo } from "./dwarf.js";

/** radius kpc, speed km/s, error below, error above */
export const DATA: readonly (readonly [number, number, number, number])[] = [
  [5.27, 226.83, 1.91, 1.90], [5.74, 230.80, 1.43, 1.35], [6.23, 231.20, 1.70, 1.10], [6.73, 229.88, 1.44, 1.32], [7.22, 229.61, 1.37, 1.11], [7.82, 229.91, 0.92, 0.88], [8.19, 228.86, 0.80, 0.67],
  [8.78, 226.50, 1.07, 0.95], [9.27, 226.20, 0.72, 0.62], [9.76, 225.94, 0.42, 0.52], [10.26, 225.68, 0.44, 0.40], [10.75, 224.73, 0.38, 0.41], [11.25, 224.02, 0.33, 0.54], [11.75, 223.86, 0.40, 0.39],
  [12.25, 222.23, 0.51, 0.37], [12.74, 220.77, 0.54, 0.46], [13.23, 220.92, 0.57, 0.40], [13.74, 217.47, 0.64, 0.51], [14.24, 217.31, 0.77, 0.66], [14.74, 217.60, 0.65, 0.68], [15.22, 217.07, 1.06, 0.80],
  [15.74, 217.38, 0.84, 1.07], [16.24, 216.14, 1.20, 1.48], [16.74, 212.52, 1.39, 1.43], [17.25, 216.41, 1.44, 1.85], [17.75, 213.70, 2.22, 1.65], [18.24, 207.89, 1.76, 1.88], [18.74, 209.60, 2.31, 2.77],
  [19.22, 206.45, 2.54, 2.36], [19.71, 201.91, 2.99, 2.26], [20.27, 199.84, 3.15, 2.89], [20.78, 198.14, 3.33, 3.37], [21.24, 195.30, 5.99, 6.50], [21.80, 213.67, 15.38, 12.18], [22.14, 176.97, 28.58, 18.57],
  [22.73, 193.11, 27.64, 19.05], [23.66, 176.63, 18.67, 16.74], [24.82, 198.42, 6.50, 6.12],
];
export const R_SUN = 8.122;
/** the paper's straight-line fit to the measured speeds */
export const measured = (r: number): number => 229 - 1.7 * (r - R_SUN);
/** points out to here are judged; beyond, the paper says its own data constrain little */
export const JUDGE_TO = 20.5;
/** our pass line, percent: the top of the paper's 2 to 5% systematic uncertainty */
export const ALLOWED = 5;
export const MASSES = ["HEAVY", "LIGHT"] as const;
export const HELD = ["VISIBLE MATTER ONLY", "DARK MATTER ADDED", "PULL CHANGED WHEN WEAK"] as const;
export const AMOUNTS: readonly (readonly [string, number])[] = [["HALF", 0.5], ["AS PUBLISHED", 1], ["ONE AND A HALF", 1.5], ["DOUBLE", 2]];

const G = 4.30091e-6; // kpc (km/s)² per Sun
const A0 = 1.2e-10 * 3.0857e19 / 1e6; // (km/s)² per kpc
const MYR = 977.79; // million years in one kpc/(km/s)
export const KLY = 3.2616; // thousand light years in a kpc

/** Bessel J1: its power series for small x, the large-x expansion beyond */
export function j1(x: number): number {
  if (x < 12) { let term = x / 2, sum = term; for (let m = 1; m < 40; m++) { term *= -x * x / (4 * m * (m + 1)); sum += term; } return sum; }
  let a = 1, p = 1, q = 0;
  for (let k = 1; k <= 7; k++) { a *= (4 - (2 * k - 1) ** 2) / (8 * k * x); const s = Math.floor(k / 2) % 2 ? -1 : 1; if (k % 2) q += s * a; else p += s * a; }
  const chi = x - 3 * Math.PI / 4;
  return Math.sqrt(2 / (Math.PI * x)) * (p * Math.cos(chi) - q * Math.sin(chi));
}

/** speed² at radius r from a disk whose density falls off exponentially outward (rd) and upward (zd) */
export function disk(r: number, mass: number, rd: number, zd: number): number {
  if (r > 12 * rd) return G * mass / r * (1 + 4.5 * (rd / r) ** 2);
  const top = 60 / rd, step = Math.min(0.2 / rd, Math.PI / (8 * r)), n = 2 * Math.ceil(top / step / 2), h = top / n;
  let sum = 0;
  for (let i = 1; i <= n; i++) { const k = i * h, f = k * j1(k * r) / (1 + (k * rd) ** 2) ** 1.5 / (1 + k * zd); sum += f * (i === n ? 1 : i % 2 ? 4 : 2); }
  return G * mass * r * sum * h / 3; // 2πG × (M / 2π rd²) × rd²
}
const plummer = (r: number, m: number, b: number): number => G * m * r * r / (r * r + b * b) ** 1.5;
const hi = 8.2e9 * 18.24 * Math.exp(2.75 / 18.24) / (2.75 + 18.24); // the gas disk's full mass, untruncated as they used it
/** speed² from visible matter alone, computed afresh */
export const visibleExact = (r: number, mass: number): number => mass === 0
  ? plummer(r, 1.067e10, 0.3) + plummer(r, 3.944e10, 5.55) + plummer(r, 3.944e10, 3.4) // Miyamoto-Nagai disks, in their plane
  : G * 1.55e10 * r / (r + 0.7) ** 2 + disk(r, 3.65e10, 2.35, 0.14) + disk(r, 1.3e9, 2.57, 0.08) + disk(r, hi, 18.24, 0.52) + disk(r, 7e7, 5, 0.1) + disk(r, 2.2e5, 3.3, 0.09);

const GRID = [...Array.from({ length: 160 }, (_, i) => (i + 1) / 4), ...Array.from({ length: 80 }, (_, i) => 42 + i * 2)];
const tables: number[][] = [];
/** the same, read from a table so that orbits are quick */
export function visible(r: number, mass: number): number {
  const t = tables[mass] ??= GRID.map((g) => visibleExact(g, mass));
  if (r <= GRID[0]!) return t[0]! * (r / GRID[0]!) ** 2;
  const last = GRID.length - 1;
  if (r >= GRID[last]!) return t[last]! * GRID[last]! / r;
  const i = r < 40 ? Math.floor(r * 4) - 1 : r < 42 ? 159 : 160 + Math.floor((r - 42) / 2);
  return t[i]! + (t[i + 1]! - t[i]!) * (r - GRID[i]!) / (GRID[i + 1]! - GRID[i]!);
}
function halo(r: number, mass: number): number {
  const x = 8.122 / 11, rs = mass === 0 ? 14.8 : 11, rho = mass === 0 ? 1.06e7 : 0.376 * 2.632e7 * x * (1 + x) ** 2, s = r / rs;
  return G * 4 * Math.PI * rho * rs ** 3 * (Math.log(1 + s) - s / (1 + s)) / r;
}
/** circular speed from the visible speed² and the dark halo's speed², under a rule */
/** Circling speed under the changed law with g† turned by k. */
export function changed(r: number, seen: number, k: number): number {
  const g = seen / r;
  return g <= 0 ? 0 : Math.sqrt(r * g / (1 - Math.exp(-Math.sqrt(g / (k * A0)))));
}
export function ruled(r: number, seen: number, dark: () => number, held: number, amount: number): number {
  const k = AMOUNTS[amount]![1];
  if (held === 1) return Math.sqrt(seen + k * dark());
  if (held === 2) return changed(r, seen, k);
  return Math.sqrt(seen);
}
/** circular speed in the Milky Way */
export const speed = (r: number, held: number, amount: number, mass: number): number => ruled(r, visible(r, mass), () => halo(r, mass), held, amount);

export interface World {
  name: string;
  speed: (r: number, held: number, amount: number, mass: number) => number;
  measured: (r: number) => number;
  /** radius kpc, speed, error below, error above */
  data: typeof DATA;
  judgeTo: number;
  /** names of the visible-mass cases; the first two are judged */
  masses: readonly string[];
  /** how a verdict speaks of a judged case, and of what is uncertain */
  cases: readonly [string, string]; unsure: string;
  rides: readonly (readonly [string, number])[];
  bins: readonly number[];
  stars: readonly (readonly [number, number, number, number])[];
  /** orbit table step in kpc, million years per second of watching, decimals for thousand light years */
  step: number; rate: number; digits: number;
  /** above: smallest and largest half-width shown; ride: size of the scene against the Milky Way's */
  zoom: readonly [number, number]; scale: number;
  /** chart: radius range kpc, top speed, speed and thousand-light-year marks */
  from: number; to: number; top: number; speeds: readonly number[]; marks: readonly number[];
  /** colour of a star at radius r; colour and relative size of the central glow */
  ink: (r: number) => string; glow: readonly [string, number];
  /** the two mass cases the shaded band runs between; a case drawn dashed, if any */
  band: readonly [number, number]; dashed?: number;
  /** words on the mass button and in the chart key, and where the key sits */
  weighs: string; measuredIn: string; between: string; keyX: number;
  notes: (held: number, amount: number) => string;
  /** the line under the verdict: how the rule does beyond this galaxy */
  headline: (held: number, amount: number) => Judged;
  /** a galaxy judged its own way, and the points that judging leaves out */
  judge?: (held: number, amount: number) => Judged;
  skips?: (i: number) => boolean;
}
const frac = (x: number): number => x - Math.floor(x);
const bins = (first: number, step: number): number[] => Array.from({ length: 41 }, (_, i) => first + i * step);
/** [radius bin, starting angle, radius jitter, height] */
const MILKY_STARS = Array.from({ length: 1500 }, (_, i): [number, number, number, number] => {
  const u = frac((i + 0.5) * 0.618034), r = Math.min(24.9, 5 - 6 * Math.log(1 - u * 0.96));
  const arm = (i % 2) * Math.PI + r * 0.34 + (frac(i * 0.7548777) - 0.5) * 1.9;
  return [Math.round((r - 5) * 2), arm, (frac(i * 0.5698403) - 0.5) * 0.09, (frac(i * 0.8191725) - 0.5) * 0.8];
});
/** a dwarf irregular has no spiral arms */
const DWARF_STARS = Array.from({ length: 1100 }, (_, i): [number, number, number, number] => {
  const u = frac((i + 0.5) * 0.618034), r = Math.min(6.3, 0.4 - 2 * Math.log(1 - u * 0.95));
  return [Math.round((r - 0.4) / 0.15), frac(i * 0.7548777) * 2 * Math.PI, (frac(i * 0.5698403) - 0.5) * 0.34, (frac(i * 0.8191725) - 0.5) * 1.2];
});
export const MILKY: World = {
  name: "Milky Way", speed, measured, data: DATA, judgeTo: JUDGE_TO, masses: MASSES,
  cases: ["the heavy visible mass", "the light"], unsure: "the visible mass",
  rides: [["nearer in", 6], ["our Sun's place", R_SUN], ["farther out", 11], ["far out", 14], ["very far out", 17], ["the edge", 20]],
  bins: bins(5, 0.5), stars: MILKY_STARS, step: 0.25, rate: 30, digits: 0, zoom: [26, 60], scale: 1,
  from: 5, to: 26, top: 320, speeds: [100, 200, 300], marks: [20, 40, 60, 80],
  ink: (r) => r < 9 ? "#ffd9a0" : r < 15 ? "#e8f1ff" : "#8fbcff", glow: ["#ffb347", 1], band: [0, 1],
  weighs: "VISIBLE MASS DRAWN", measuredIn: "the Milky Way", between: "the light and heavy visible mass", keyX: 80,
  notes: () => "The inner 16 thousand light years are not measured here. Sources: Eilers 2019; Pouliasis 2017; de Salas 2019; McGaugh 2016.",
  headline: (held, amount) => titled(both(held, amount)),
};
const titled = (j: Judged): Judged => ({ state: j.state, word: j.word, line: `BOTH GALAXIES, ${j.word}: ${j.line}` });
export const DWARF: World = {
  name: "DDO 154", speed: (r, held, amount, mass) => ruled(r, dwarfSeen(r, mass), () => dwarfHalo(r, mass), held, amount),
  measured: clocked, data: ROWS.map((p) => [p[0], p[1], p[2], p[2]] as const), judgeTo: 6,
  masses: ["HEAVY", "LIGHT", "ALMOST NOTHING"], cases: ["heavy stars", "light ones"], unsure: "what its stars weigh",
  rides: [["near the centre", 1], ["inner", 2], ["halfway out", 3], ["outer", 4], ["the edge", 5]],
  bins: bins(0.4, 0.15), stars: DWARF_STARS, step: 0.05, rate: 60, digits: 1, zoom: [6.5, 18], scale: 0.25,
  from: 0.25, to: 6.5, top: 70, speeds: [20, 40, 60], marks: [5, 10, 15, 20],
  ink: (r) => r < 1.2 ? "#ffd9a0" : "#7fc4ff", glow: ["#3f8fd0", 0.5], band: [0, 1], dashed: 2,
  weighs: "STARS WEIGH", measuredIn: "DDO 154", between: "light and heavy stars", keyX: 560,
  notes: (held, amount) => `DDO 154 is about 13 million light years away and mostly gas. Distance (4.04 Mpc) and tilt are taken as published. ${held === 2 && amount === 1 ? "A nearer distance also measured, 3.94 Mpc, does not rescue it. " : ""}It comes from SPARC, the collection the changed law's strength was measured from, so it is not a fully independent check. Its dark halo was fitted by us. Sources: Lelli 2016; McGaugh 2016.`,
  headline: (held, amount) => titled(both(held, amount)),
};

/** root-mean-square miss from the measured speeds, percent, and whether it runs fast (+) or slow (−) on average */
export function miss(held: number, amount: number, mass: number, w: World = MILKY): { rms: number; mean: number } {
  const d = w.data.filter((p) => p[0] <= w.judgeTo).map((p) => w.speed(p[0], held, amount, mass) / p[1] - 1);
  return { rms: 100 * Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length), mean: 100 * d.reduce((a, v) => a + v, 0) / d.length };
}
export interface Judged { state: "pass" | "fail" | "open"; word: string; line: string }
export function verdict(held: number, amount: number, w: World = MILKY): Judged {
  if (w.judge) return w.judge(held, amount);
  const m = [miss(held, amount, 0, w), miss(held, amount, 1, w)], ok = m.map((x) => x.rms <= ALLOWED);
  const pc = (i: number): string => `${m[i]!.rms.toFixed(1)}%`;
  const spare = w.masses.length > 2 && held !== 0 && miss(held, amount, 2, w).rms <= ALLOWED ? " It fits only with stars that weigh almost nothing." : "";
  if (!ok[0] && !ok[1]) return { state: "fail", word: "BREAKS", line: `Their galaxy turns ${m[0]!.mean < 0 ? "too slowly" : "too fast"}: ${pc(0)} off with ${w.cases[0]}, ${pc(1)} with ${w.cases[1]} (we allow ${ALLOWED}%).${spare}` };
  if (ok[0] !== ok[1]) { const good = ok[0] ? 0 : 1; return { state: "open", word: "CANNOT TELL", line: `It fits with ${good ? "the light" : "the heavy"} case (${pc(good)} off) but not the other (${pc(1 - good)}; we allow ${ALLOWED}%). We do not know ${w.unsure} well enough.` }; }
  if (held === 1) return { state: "open", word: "FITS, BUT WAS FITTED", line: `Within ${pc(0)} and ${pc(1)}. But each halo's size was chosen to fit this very curve, so this is no test of dark matter.` };
  return { state: "pass", word: "SURVIVES", line: `Within ${pc(0)} and ${pc(1)} either way, and nothing was tuned to this galaxy.` };
}
/** does one rule survive both galaxies? */
export function both(held: number, amount: number): Judged {
  const a = verdict(held, amount, MILKY), b = verdict(held, amount, DWARF), each = `Milky Way: ${a.word}. DDO 154: ${b.word}.`;
  if (a.state === "fail" || b.state === "fail") return { state: "fail", word: "BREAKS", line: `${each} This rule does not survive both galaxies.` };
  if (a.state === "pass" && b.state === "pass") return { state: "pass", word: "SURVIVES", line: `${each} One rule survives both.` };
  if (held === 1) return { state: "open", word: "FITS, BUT WAS FITTED", line: `${each} Each galaxy was given its own hidden mass to make it fit.` };
  return { state: "open", word: "CANNOT TELL", line: `${each} We cannot say that one rule survives both.` };
}

export const STEP = 5, SPAN = 3000; // million years between samples, and watched
/** a star that now circles at radius r0 with the measured speed, then feels their pull: [radius, angle] every STEP */
export function orbit(r0: number, held: number, amount: number, mass: number, w: World = MILKY): { pts: [number, number][]; near: number; far: number } {
  const n1 = 1 / w.step, curve = Array.from({ length: 481 }, (_, i) => w.speed(Math.max(w.step, i * w.step), held, amount, mass) ** 2);
  const v2 = (r: number): number => { const i = Math.floor(r * n1); return i < 480 ? curve[i]! + (curve[i + 1]! - curve[i]!) * (r * n1 - i) : w.speed(r, held, amount, mass) ** 2; };
  const L = r0 * w.measured(r0), dt = 1 / MYR, pts: [number, number][] = [[r0, 0]];
  let r = r0, u = 0, a = 0, near = r0, far = r0;
  const push = (x: number): number => L * L / x ** 3 - v2(x) / x;
  let f = push(r);
  for (let n = 1; n <= SPAN; n++) {
    u += f * dt / 2; const before = r; r = Math.max(0.3 * w.scale, r + u * dt); f = push(r); u += f * dt / 2;
    a += L / (before * r) * dt; near = Math.min(near, r); far = Math.max(far, r);
    if (n % STEP === 0) pts.push([r, a]);
  }
  return { pts, near, far };
}
export function at(o: { pts: [number, number][] }, myr: number): [number, number] {
  const k = Math.min(o.pts.length - 1.001, Math.max(0, myr / STEP)), i = Math.floor(k), f = k - i, a = o.pts[i]!, b = o.pts[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const COLOUR = { pass: "#8dffc8", fail: "#ff7a66", open: "#ffd278" } as const;

export function openGalaxy(parent: HTMLElement, held0: number, amount0: number, gone: () => void, keep: (held: number, amount: number) => void, linked: boolean, only?: World): () => void {
  const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
  root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:8px;overflow:auto";
  c.width = 960; c.height = 540; c.style.cssText = "width:min(960px,100%,118vh);border:1px solid #24405a;flex:none;cursor:grab;touch-action:none";
  bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center"; text.style.cssText = "max-width:960px;line-height:1.35;text-align:center";
  let held = held0, amount = amount0, ride = 1, riding = false, began = performance.now(), frame = 0, yaw = 0, drag: number | null = null, child: (() => void) | null = null;
  let w = only ?? MILKY, zoom = w.zoom[0], v = verdict(held, amount, w), two = w.headline(held, amount), mine = orbit(w.rides[ride]![1], held, amount, 0, w), bins = w.bins.map((r) => orbit(r, held, amount, 0, w)), mass = 0;
  const button = (label: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement("button"); b.textContent = label;
    b.style.cssText = "font:13px system-ui,sans-serif;padding:6px 10px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
    b.onclick = () => { act(); b.blur(); }; bar.append(b); return b;
  };
  const redo = (): void => {
    v = verdict(held, amount, w); two = w.headline(held, amount); mine = orbit(w.rides[ride]![1], held, amount, mass, w); bins = w.bins.map((r) => orbit(r, held, amount, mass, w)); began = performance.now();
    if (linked) keep(held, amount); label();
  };
  const where = button("", () => { if (only) { close(); return; } w = w === MILKY ? DWARF : MILKY; mass = 0; ride = 1; yaw = 0; zoom = w.zoom[0]; redo(); });
  const holds = button("", () => { held = (held + 1) % HELD.length; amount = 1; redo(); });
  const much = button("", () => { amount = (amount + 1) % AMOUNTS.length; redo(); });
  const seen = button("", () => { mass = (mass + 1) % w.masses.length; redo(); });
  const view = button("", () => { riding = !riding; yaw = 0; label(); });
  const which = button("", () => { ride = (ride + 1) % w.rides.length; redo(); });
  if (!only) button("EVERY GALAXY AT ONCE", () => {
    child = openEvery(parent, held, amount, (h, a) => { child = null; if (h !== held || a !== amount) { held = h; amount = a; redo(); } }, (h, a) => { linked = true; keep(h, a); }, linked);
  });
  button("START AGAIN", () => { began = performance.now(); });
  if (!linked) { const put = button("PUT THIS IN YOUR UNIVERSE", () => { keep(held, amount); linked = true; label(); put.remove(); }); }
  const close = (): void => { cancelAnimationFrame(frame); root.remove(); gone(); };
  /** Esc closes whatever is on top */
  const escape = (): void => { if (child) child(); else close(); };
  button("CLOSE (Esc)", close);
  const label = (): void => {
    where.textContent = only ? "BACK TO EVERY GALAXY" : w === MILKY ? "GO TO THE SMALL GAS GALAXY" : "GO BACK TO THE MILKY WAY";
    holds.textContent = `HELD BY: ${HELD[held]}`;
    much.textContent = held === 0 ? "NOTHING ADDED" : `${held === 1 ? "DARK MATTER" : "WEAK-PULL SETTING"}: ${AMOUNTS[amount]![0]}`; much.disabled = held === 0; much.style.opacity = held === 0 ? "0.4" : "1";
    seen.textContent = `${w.weighs}: ${w.masses[mass]}`; view.textContent = riding ? "LOOK FROM ABOVE" : "RIDE A STAR"; which.textContent = `STAR: ${w.rides[ride]![0].toUpperCase()}`;
    const r0 = w.rides[ride]![1], kly = (r: number): string => (r * KLY).toFixed(w.digits);
    const fate = mine.far < r0 * 1.15 && mine.near > r0 * 0.85 ? `stays between ${kly(mine.near)} and ${kly(mine.far)}` : mine.far > r0 * 5 ? `is flung out as far as ${kly(mine.far)}` : `swings between ${kly(mine.near)} and ${kly(mine.far)}`;
    text.innerHTML = `<b style="font-size:16px;color:${COLOUR[v.state]}">${w.name}: ${v.word}. ${v.line}</b><br><b style="color:${COLOUR[two.state]}">${two.line}</b><br>Your star starts ${kly(r0)} thousand light years out at the speed measured there, and ${fate} thousand light years.` +
      `<div style="font-size:11px;opacity:0.7;margin-top:3px">${linked ? "This is your universe's galaxy rule. " : "Your universe is unchanged until you put this in it. "}It is separate from PULL and LEAK DIMENSIONS. ${held === 2 ? "A changed law that fits galaxies still has to explain galaxy clusters and the early universe; neither is judged here. " : ""}` +
      `Stars are tracers: the mass that pulls them is held still, so no arms or bar push back. ${w.notes(held, amount)}</div>`;
  };
  c.onpointerdown = (e) => { drag = e.clientX; c.setPointerCapture?.(e.pointerId); };
  c.onpointerup = () => { drag = null; };
  c.onpointermove = (e) => { if (drag === null) return; yaw -= (e.clientX - drag) * 0.005; drag = e.clientX; };

  const paint = (now: number): void => {
    if (!root.isConnected) return;
    if (child) { frame = requestAnimationFrame(paint); return; }
    const g = c.getContext("2d")!, myr = (Math.max(0, now - began) / 1000 * w.rate) % SPAN, colour = COLOUR[v.state];
    const disc = (x: number, y: number, r: number, ink: string): void => { g.fillStyle = ink; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
    const say = (s: string, x: number, y: number, ink: string, size: number, align: CanvasTextAlign = "left"): void => { g.fillStyle = ink; g.font = `${size}px system-ui,sans-serif`; g.textAlign = align; g.fillText(s, x, y); };
    g.fillStyle = "#02040a"; g.fillRect(0, 0, 960, 540);
    const r0 = w.rides[ride]![1], spot = at(mine, myr), turn = (r: number): number => w.measured(r) / r * myr / MYR, z0 = w.scale;
    const xy = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];
    const ink = w.ink;
    g.save(); g.beginPath(); g.rect(0, 0, 960, 340); g.clip();
    if (!riding) {
      zoom += (Math.max(w.zoom[0], at(bins[30]!, myr)[0] * 1.1) - zoom) * 0.05;
      const k = 150 / Math.min(w.zoom[1], zoom);
      for (const [cx, theirs] of [[240, false], [720, true]] as const) {
        g.save(); g.beginPath(); g.rect(cx - 240, 0, 480, 340); g.clip();
        const put = (r: number, a: number, size: number, shade: string): void => { const [x, y] = xy(r, a); disc(cx + x * k, 175 - y * k, size, shade); };
        for (const [size, alpha] of [[5, 0.12], [3, 0.2], [1.5, 0.4]] as const) { g.globalAlpha = alpha; disc(cx, 175, size * z0 * w.glow[1] * k, w.glow[0]); }
        g.globalAlpha = 0.85;
        for (const [b, a0, j] of w.stars) { const r = w.bins[b]!, p = theirs ? at(bins[b]!, myr) : [r, turn(r)] as const; put(p[0] * (1 + j), a0 + p[1], 1.2, ink(r)); }
        g.globalAlpha = 1;
        // a straight line of marker stars: watch how each galaxy winds it up
        for (let b = 0; b < w.bins.length; b += 4) { const r = w.bins[b]!, p = theirs ? at(bins[b]!, myr) : [r, turn(r)] as const; put(p[0], p[1], 3.5, "#7fdbca"); }
        const me = theirs ? spot : [r0, turn(r0)] as const; put(me[0], me[1], 6, theirs ? colour : "#ffffff");
        g.restore();
        say(theirs ? `THEIRS: ${HELD[held]}` : "OURS: AS MEASURED", cx, 22, theirs ? colour : "#e8f1ff", 16, "center");
      }
      g.strokeStyle = "#24405a"; g.beginPath(); g.moveTo(480, 0); g.lineTo(480, 340); g.stroke();
    } else {
      // behind your star, looking in towards the centre of their galaxy
      const dir = spot[1] + yaw, [sx, sy] = xy(1, dir), [mx, my] = xy(spot[0], spot[1]);
      const eye: V = [mx + sx * 5 * z0, my + sy * 5 * z0, 2.2 * z0], ahead = unit(sub([mx - sx * 6 * z0, my - sy * 6 * z0, 0], eye)), right = unit(cross(ahead, [0, 0, 1])), over = cross(right, ahead);
      const see = (q: V): [number, number, number] | null => { const d = sub(q, eye), z = dot(d, ahead); return z < 0.3 * z0 ? null : [480 + 560 * dot(d, right) / z, 170 - 560 * dot(d, over) / z, z]; };
      const core = see([0, 0, 0]);
      if (core) for (const [size, alpha] of [[5, 0.1], [2.5, 0.2], [1, 0.5]] as const) { g.globalAlpha = alpha; disc(core[0], core[1], 560 * size * z0 * w.glow[1] / core[2], w.glow[0]); }
      g.globalAlpha = 1;
      for (const [b, a0, j, h] of w.stars) { const p = at(bins[b]!, myr), q = see([...xy(p[0] * (1 + j), a0 + p[1]), h * z0]); if (q) disc(q[0], q[1], Math.min(4, Math.max(0.8, 14 * z0 / q[2])), ink(w.bins[b]!)); }
      const ring = (r: number, shade: string, dash: number[]): void => {
        g.strokeStyle = shade; g.setLineDash(dash); g.beginPath(); let pen = false;
        for (let i = 0; i <= 120; i++) { const q = see([...xy(r, i * Math.PI / 60), 0]); if (!q) { pen = false; continue; } if (pen) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); pen = true; }
        g.stroke(); g.setLineDash([]);
      };
      ring(r0, "#e8f1ff", [8, 7]);
      const ours = see([...xy(r0, turn(r0)), 0]), me = see([mx, my, 0]);
      if (ours) { g.strokeStyle = "#ffffff"; g.beginPath(); g.arc(ours[0], ours[1], 8, 0, 2 * Math.PI); g.stroke(); }
      if (me) disc(me[0], me[1], 7, colour);
      say(`You are ${(spot[0] * KLY).toFixed(w.digits)} thousand light years out`, 14, 24, colour, 16);
      say("dashed ring and hollow dot: the path as measured", 946, 24, "#e8f1ff", 13, "right");
    }
    g.restore();
    say(`${myr.toFixed(0)} million years from now`, 480, 332, "#ffd278", 14, "center");
    // the check: measured speeds against theirs
    const X = (r: number): number => 70 + r / w.to * 860, Y = (s: number): number => 510 - Math.min(w.top, s) / w.top * 155;
    g.strokeStyle = "#24405a"; g.lineWidth = 1; g.beginPath(); g.moveTo(70, 355); g.lineTo(70, 510); g.lineTo(930, 510); g.stroke();
    for (const s of w.speeds) say(`${s}`, 62, Y(s) + 4, "#8fa6c0", 11, "right");
    for (const k of w.marks) say(`${k}`, X(k / KLY), 524, "#8fa6c0", 11, "center");
    say("speed of circling stars, km/s, against distance from the centre in thousand light years", 500, 536, "#8fa6c0", 11, "center");
    if (w.judgeTo < w.to && !w.judge && w === MILKY) { g.fillStyle = "rgba(143,166,192,0.1)"; g.fillRect(X(JUDGE_TO), 355, 930 - X(JUDGE_TO), 155); say("not judged", X(JUDGE_TO) + 6, 368, "#8fa6c0", 11); }
    const rs = Array.from({ length: 85 }, (_, i) => w.from + i / 84 * (w.to - w.from)), curves = w.band.map((m) => rs.map((r) => w.speed(r, held, amount, m)));
    g.fillStyle = colour; g.globalAlpha = 0.22; g.beginPath();
    rs.forEach((r, i) => g.lineTo(X(r), Y(curves[0]![i]!))); for (let i = rs.length - 1; i >= 0; i--) g.lineTo(X(rs[i]!), Y(curves[1]![i]!));
    g.closePath(); g.fill(); g.globalAlpha = 1;
    curves.forEach((line, m) => { g.strokeStyle = colour; g.lineWidth = w.band[m] === mass ? 2.5 : 1; g.beginPath(); rs.forEach((r, i) => g.lineTo(X(r), Y(line[i]!))); g.stroke(); });
    // a case outside the band is drawn on its own, dashed if it is the what-if one
    if (!w.band.includes(mass)) { g.strokeStyle = colour; g.lineWidth = 2.5; g.setLineDash(mass === w.dashed ? [7, 5] : []); g.beginPath(); for (const r of rs) g.lineTo(X(r), Y(w.speed(r, held, amount, mass))); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = "#e8f1ff"; g.lineWidth = 1;
    w.data.forEach(([r, s, lo, up], i) => { const ink = w.skips?.(i) ? "#66758c" : "#e8f1ff"; g.strokeStyle = ink; g.beginPath(); g.moveTo(X(r), Y(s + up)); g.lineTo(X(r), Y(s - lo)); g.stroke(); disc(X(r), Y(s), 2.2, ink); });
    say(`white: measured in ${w.measuredIn}`, w.keyX, 490, "#e8f1ff", 12); say(`colour: theirs, between ${w.between}${mass === w.dashed ? "; dashed: almost none" : ""}`, w.keyX, 505, colour, 12);
    g.strokeStyle = colour; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(X(r0), 355); g.lineTo(X(r0), 510); g.stroke(); g.setLineDash([]);
    frame = requestAnimationFrame(paint);
  };
  root.append(c, bar, text); parent.append(root); label(); frame = requestAnimationFrame(paint);
  return escape;
}
