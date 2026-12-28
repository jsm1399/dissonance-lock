// EVERY GALAXY: one rule, 147 measured galaxies at once. Each is a world you can step into (galaxy.ts).
// The scoring below was fixed before any result was looked at, and is the same for every rule:
//   stars weigh 0.5 per unit of 3.6 µm light in disks and 0.7 in bulges (McGaugh, Lelli & Schombert 2016);
//   only points measured to better than 10% are judged (their published cut);
//   a galaxy survives if its root-mean-square speed miss is 10% or less. The counts at 5% and 20% are shown too.
import { SPARC } from "./sparc-data.js";
import { HELD, AMOUNTS, KLY, ruled, openGalaxy, type World, type Judged } from "./galaxy.js";
import { doubted, openBench } from "./doubt.js";

export const LINE = 10, OTHER_LINES = [5, 20] as const;
export const STARS: readonly (readonly [string, number])[] = [["AS PUBLISHED (0.5)", 1], ["LIGHT (0.2)", 0.4], ["HEAVY (0.7)", 1.4]];
const G = 4.30091e-6;

export interface Galaxy { name: string; far: number; rows: readonly (readonly [number, number, number, number, number, number])[] }
export const GALAXIES: readonly Galaxy[] = SPARC.map(([name, far, f]) => ({ name, far, rows: Array.from({ length: f.length / 6 }, (_, i) => f.slice(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number]) }))
  // six of the 153 have no point measured well enough to judge
  .filter((g) => g.rows.some((p) => p[2] < 0.1 * p[1]))
  // slowest first
  .sort((a, b) => Math.max(...a.rows.map((p) => p[1])) - Math.max(...b.rows.map((p) => p[1])));
export const judged = (p: Galaxy["rows"][number]): boolean => p[2] < 0.1 * p[1];

/** column i at radius r: straight lines between the rows */
function between(g: Galaxy, r: number, i: number): number {
  const a = g.rows; let n = 1; while (n < a.length - 1 && a[n]![0] < r) n++;
  const p = a[n - 1]!, q = a[n]!;
  return p[i]! + (q[i]! - p[i]!) * (r - p[0]) / (q[0] - p[0]);
}
/** speed² from visible matter: like a solid body inside the first row, like a point mass beyond the last */
export function seen(g: Galaxy, r: number, stars: number): number {
  const first = g.rows[0]!, last = g.rows[g.rows.length - 1]!, k = STARS[stars]![1];
  const at = (i: number): number => r <= first[0] ? first[i]! : r >= last[0] ? last[i]! : between(g, r, i);
  const sq = (x: number): number => x * Math.abs(x); // a negative part pulls outward, as SPARC defines it
  const s = Math.max(0, sq(at(3)) + k * (0.5 * sq(at(4)) + 0.7 * sq(at(5))));
  return r < first[0] ? s * (r / first[0]) ** 2 : r > last[0] ? s * last[0] / r : s;
}
export function measured(g: Galaxy, r: number): number {
  const first = g.rows[0]!, last = g.rows[g.rows.length - 1]!;
  return r < first[0] ? first[1] * r / first[0] : r > last[0] ? last[1] : between(g, r, 1);
}

/** a cored (pseudo-isothermal) dark halo: [V∞², core radius] */
export type Halo = readonly [number, number];
const shape = (r: number, core: number): number => 1 - core / r * Math.atan(r / core);
export const halo = (r: number, [v2, core]: Halo): number => v2 * shape(r, core);
const fits = new Map<string, Halo>();
/** the halo that fits this galaxy best: two numbers chosen to match the very curve it is judged on */
export function fitted(g: Galaxy, stars: number): Halo {
  const key = `${g.name}/${stars}`, had = fits.get(key);
  if (had) return had;
  const best = bestHalo(g.rows.filter(judged).map((p) => ({ r: p[0], v: p[1], s: seen(g, p[0], stars) })), g.rows[g.rows.length - 1]![0]);
  fits.set(key, best);
  return best;
}
export function bestHalo(pts: readonly { r: number; v: number; s: number }[], outer = pts[pts.length - 1]!.r): Halo {
  const fastest = Math.max(...pts.map((p) => p.v)) ** 2;
  let best: Halo = [0, 1], least = Infinity;
  for (let i = 0; i <= 48; i++) {
    const core = 0.02 * 5000 ** (i / 48), h = pts.map((p) => shape(p.r, core));
    const cost = (x: number): number => pts.reduce((a, p, j) => a + (Math.sqrt(p.s + x * h[j]!) / p.v - 1) ** 2, 0);
    let lo = 0, hi = 4 * fastest / shape(outer, core);
    for (let n = 0; n < 40; n++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (cost(a) < cost(b)) hi = b; else lo = a; }
    const c = cost(lo);
    if (c < least) { least = c; best = [lo, core]; }
  }
  return best;
}
export const speed = (g: Galaxy, r: number, held: number, amount: number, stars: number): number =>
  ruled(r, seen(g, r, stars), () => halo(r, fitted(g, stars)), held, amount);

/** percent: root-mean-square miss over the judged points, and the average (+ fast, − slow) */
export interface Score { rms: number; mean: number }
export function score(g: Galaxy, held: number, amount: number, stars: number): Score {
  const d = g.rows.filter(judged).map((p) => speed(g, p[0], held, amount, stars) / p[1] - 1);
  return { rms: 100 * Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length), mean: 100 * d.reduce((a, v) => a + v, 0) / d.length };
}
const sheets = new Map<string, Score[]>();
export function scores(held: number, amount: number, stars: number): Score[] {
  const key = `${held}/${held === 0 ? 1 : amount}/${stars}`;
  let s = sheets.get(key);
  if (!s) sheets.set(key, s = GALAXIES.map((g) => score(g, held, amount, stars)));
  return s;
}
/** the middle galaxy's miss, percent: it does not depend on where the pass line is put */
export function typical(held: number, amount: number, stars: number): number {
  const s = scores(held, amount, stars).map((x) => x.rms).sort((a, b) => a - b), n = s.length;
  return (s[(n - 1) >> 1]! + s[n >> 1]!) / 2;
}
export const survivors = (held: number, amount: number, stars: number, line = LINE): number => scores(held, amount, stars).filter((s) => s.rms <= line).length;
/** numbers somebody had to choose from data to make the rule work */
export const chosen = (held: number): string => held === 0 ? "no chosen numbers" : held === 1 ? `${2 * GALAXIES.length} chosen numbers, two for each galaxy` : "1 chosen number, shared by all";

/** this galaxy as a world to watch and ride */
export function world(g: Galaxy): World {
  const rows = g.rows, first = rows[0]![0], R = rows[rows.length - 1]![0], fastest = Math.max(...rows.map((p) => p[1]));
  const nice = (x: number): number => { const u = 10 ** Math.floor(Math.log10(x)); return (x / u < 1.5 ? 1 : x / u < 3.5 ? 2 : x / u < 7.5 ? 5 : 10) * u; };
  const top = Math.ceil(fastest * 1.4 / 10) * 10, sStep = nice(top / 3), mStep = nice(R * 1.08 * KLY / 4);
  const low = 0.06 * R, step = (R - low) / 40, frac = (x: number): number => x - Math.floor(x);
  const stars = Array.from({ length: 900 }, (_, i): [number, number, number, number] => {
    const u = frac((i + 0.5) * 0.618034), r = Math.max(low, Math.min(R, -R / 3 * Math.log(1 - u * 0.95)));
    return [Math.round((r - low) / step), frac(i * 0.7548777) * 2 * Math.PI, (frac(i * 0.5698403) - 0.5) * 0.2, (frac(i * 0.8191725) - 0.5) * R / 20];
  });
  const half = R / 2, turn = 2 * Math.PI * half / measured(g, half) * 977.79;
  return {
    name: g.name, speed: (r, held, amount, m) => speed(g, r, held, amount, m), measured: (r) => measured(g, r),
    data: rows.map((p) => [p[0], p[1], p[2], p[2]] as const), judgeTo: R, masses: STARS.map((s) => s[0]),
    cases: ["", ""], unsure: "what its stars weigh",
    rides: ([["near the centre", 0.15], ["inner", 0.35], ["halfway out", 0.55], ["outer", 0.75], ["the edge", 0.95]] as const).map(([n, f]) => [n, Math.max(first, f * R)] as const),
    bins: Array.from({ length: 41 }, (_, i) => low + i * step), stars,
    step: R / 240, rate: turn / 7, digits: R * KLY < 40 ? 1 : 0, zoom: [R * 1.18, R * 2.8], scale: R / 25,
    from: R / 40, to: R * 1.08, top, speeds: [1, 2, 3, 4].map((i) => i * sStep).filter((s) => s <= top), marks: [1, 2, 3, 4, 5, 6].map((i) => i * mStep).filter((k) => k <= R * 1.08 * KLY),
    ink: (r) => r < R * 0.2 ? "#ffd9a0" : "#7fc4ff", glow: fastest > 150 ? ["#ffb347", 0.8] : ["#3f8fd0", 0.5],
    band: [1, 2], weighs: "STARS WEIGH", measuredIn: g.name, between: "light and heavy stars", keyX: 560,
    skips: (i) => !judged(rows[i]!),
    judge: (held, amount): Judged => {
      const s = score(g, held, amount, 0), off = `${s.rms.toFixed(1)}% off (we allow ${LINE}%)`;
      if (s.rms > LINE) return { state: "fail", word: "BREAKS", line: `It turns ${s.mean < 0 ? "too slowly" : "too fast"}: ${off}.` };
      return held === 1 ? { state: "open", word: "FITS, BUT WAS FITTED", line: `${off}, with a halo chosen to match this very curve.` } : { state: "pass", word: "SURVIVES", line: `${off}.` };
    },
    headline: (held, amount): Judged => ({ state: "open", word: "", line: `THE SAME RULE ON ALL ${GALAXIES.length}: ${survivors(held, amount, 0)} survive, with ${chosen(held)}.` }),
    notes: () => `${g.name} is ${(g.far * KLY).toFixed(0)} million light years away. The verdict always uses stars at the published weight; grey points are measured to 10% or worse and not judged. Distance and tilt are taken as published. Its dark halo is our fit. Sources: Lelli 2016 (SPARC); McGaugh 2016.`,
  };
}

const COLS = 17, TOP = 46, W = 960 / COLS, H = 52;
/** which galaxy is under a point of the 960 by 540 field, or -1 */
export function under(x: number, y: number): number {
  const col = Math.floor(x / W), row = Math.floor((y - TOP) / H), i = row * COLS + col;
  return col >= 0 && col < COLS && row >= 0 && i < GALAXIES.length ? i : -1;
}

/** the field of worlds; returns what Esc should do */
export function openEvery(parent: HTMLElement, held0: number, amount0: number, gone: (held: number, amount: number) => void, keep: (held: number, amount: number) => void, linked: boolean): () => void {
  const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
  root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:8px;overflow:auto";
  c.width = 960; c.height = 540; c.style.cssText = "width:min(960px,100%,118vh);border:1px solid #24405a;flex:none;cursor:pointer";
  bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center"; text.style.cssText = "max-width:960px;line-height:1.35;text-align:center";
  let held = held0, amount = amount0, stars = 0, hover = -1, doubt = false, frame = 0, began = performance.now(), child: (() => void) | null = null;
  let sheet = scores(held, amount, stars);
  const button = (label: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement("button"); b.textContent = label;
    b.style.cssText = "font:13px system-ui,sans-serif;padding:6px 10px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
    b.onclick = () => { act(); b.blur(); }; bar.append(b); return b;
  };
  const redo = (): void => { sheet = doubt ? doubted(held, amount, stars) : scores(held, amount, stars); began = performance.now(); label(); };
  const change = (): void => { if (linked) keep(held, amount); redo(); };
  const holds = button("", () => { held = (held + 1) % HELD.length; amount = 1; change(); });
  const much = button("", () => { amount = (amount + 1) % AMOUNTS.length; change(); });
  const weigh = button("", () => { stars = (stars + 1) % STARS.length; redo(); });
  const room = button("", () => { doubt = !doubt; redo(); });
  const close = (): void => { cancelAnimationFrame(frame); root.remove(); gone(held, amount); };
  button("CLOSE (Esc)", close);
  const tally = (h: number): string => { const a = h === held ? amount : 1; return `<b style="color:${h === held ? "#ffd278" : "#8fa6c0"}">${HELD[h]}: ${survivors(h, a, stars)} (typical miss ${typical(h, a, stars).toFixed(0)}%)</b>`; };
  const label = (): void => {
    holds.textContent = `HELD BY: ${HELD[held]}`;
    much.textContent = held === 0 ? "NOTHING ADDED" : `${held === 1 ? "DARK MATTER" : "WEAK-PULL SETTING"}: ${AMOUNTS[amount]![0]}`; much.disabled = held === 0; much.style.opacity = held === 0 ? "0.4" : "1";
    room.textContent = `ROOM FOR DOUBT: ${doubt ? "ON" : "OFF"}`;
    weigh.textContent = `STARS WEIGH: ${STARS[stars]![0]}`;
    const n = survivors(held, amount, stars), [tight, loose] = OTHER_LINES.map((l) => survivors(held, amount, stars, l));
    const cost = held === 0 ? "This rule chooses no numbers." : held === 1 ? `This needed ${2 * GALAXIES.length} chosen numbers, two new ones for every galaxy, each picked to match the curve it is judged on. A fit here is no test.`
      : "This uses 1 number (g†) for every galaxy. It was measured from these very galaxies, so this check favours it and is not independent.";
    const now = sheet.filter((s) => s.rms <= LINE).length;
    const freed = doubt ? `<b style="color:#5ad1ff">ROOM FOR DOUBT: ${now} survive, ${now - n} turned blue by moving within published errors.</b> The price: distance, tilt and star weight are free for every galaxy, ${3 * GALAXIES.length} moved numbers, each penalised for straying${held === 1 ? ", and the halos refitted" : ""}.<br>` : "";
    text.innerHTML = freed + `<b style="font-size:16px">${doubt ? "Without doubt, " : ""}${HELD[held]}: ${n} of ${GALAXIES.length} galaxies survive, ${GALAXIES.length - n} break.</b> At a ${OTHER_LINES[0]}% line: ${tight}. At ${OTHER_LINES[1]}%: ${loose}.<br>${cost}<br>Survivors by rule, same stars and line: ${[0, 1, 2].map(tally).join(" · ")}<br>` +
      `<b>${doubt ? "" : "Click a galaxy to watch it turn and ride a star in it."}</b><br>${doubt ? "Click a galaxy to move it yourself." : "Turn on ROOM FOR DOUBT to move each galaxy within its published errors."}` +
      `<div style="font-size:11px;opacity:0.7;margin-top:3px">SPARC (Lelli 2016), 175 galaxies less 12 with disturbed motion, 10 seen nearly face-on and 6 with no point measured to better than 10%. A galaxy survives if its speeds are within ${LINE}% (root mean square); the line is our choice. Gas and g† uncertainties are not in the verdicts, nor are distance and tilt unless ROOM FOR DOUBT is on, the law is applied to the in-plane pull only, and clusters and the early universe are not judged.</div>`;
  };
  const spot = (e: MouseEvent): number => { const b = c.getBoundingClientRect(); return under((e.clientX - b.left) * 960 / (b.width || 960), (e.clientY - b.top) * 540 / (b.height || 540)); };
  c.onmousemove = (e) => { hover = spot(e); };
  c.onmouseleave = () => { hover = -1; };
  c.onclick = (e) => {
    const i = spot(e);
    if (i < 0 || child) return;
    const g = GALAXIES[i]!, watch = (): void => { child = openGalaxy(parent, held, amount, () => { child = null; }, (h, a) => { held = h; amount = a; linked = true; change(); }, linked, world(g)); };
    if (doubt) child = openBench(parent, g, held, amount, stars, watch, () => { child = null; }); else watch();
  };
  const paint = (now: number): void => {
    if (!root.isConnected) return;
    if (child) { frame = requestAnimationFrame(paint); return; }
    const g = c.getContext("2d")!, t = (Math.max(0, now - began) / 1000) % 12;
    const disc = (x: number, y: number, r: number, ink: string): void => { g.fillStyle = ink; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
    const say = (s: string, x: number, y: number, ink: string, size: number, align: CanvasTextAlign = "left"): void => { g.fillStyle = ink; g.font = `${size}px system-ui,sans-serif`; g.textAlign = align; g.fillText(s, x, y); };
    g.fillStyle = "#02040a"; g.fillRect(0, 0, 960, 540);
    const n = sheet.filter((s) => s.rms <= LINE).length, good = held === 1 ? "#ffd278" : "#8dffc8";
    say(`${GALAXIES.length} MEASURED GALAXIES, ONE RULE`, 14, 28, "#e8f1ff", 18);
    say(held === 1 ? `${n} FIT (fitted)` : `${n} SURVIVE`, 790, 28, good, 18, "right"); say(`${GALAXIES.length - n} BREAK`, 946, 28, "#ff7a66", 18, "right");
    GALAXIES.forEach((gal, i) => {
      const s = sheet[i]!, x = (i % COLS + 0.5) * W, y = TOP + (Math.floor(i / COLS) + 0.5) * H, ink = s.rms > LINE ? "#ff7a66" : doubt && scores(held, amount, stars)[i]!.rms > LINE ? "#5ad1ff" : good;
      // bigger galaxies are drawn bigger
      const r = 11 + 4 * Math.max(0, Math.min(2.4, Math.log(gal.rows[gal.rows.length - 1]![0])));
      g.globalAlpha = i === hover ? 0.5 : 0.2; disc(x, y, r, ink); g.globalAlpha = 0.45; disc(x, y, r * 0.35, ink); g.globalAlpha = 0.8;
      const ours = t * Math.PI / 2 + i, theirs = i + t * Math.PI / 2 * (1 + s.mean / 100);
      for (let k = 1; k <= 7; k++) { const rr = r * (0.25 + 0.09 * k), a = i + k * 2.4 + (theirs - i) / (0.25 + 0.09 * k) * 0.6; disc(x + rr * Math.cos(a), y - rr * Math.sin(a), 0.9, "#cfe4ff"); }
      g.globalAlpha = 1;
      disc(x + r * Math.cos(ours), y - r * Math.sin(ours), 2.2, "#ffffff"); disc(x + r * Math.cos(theirs), y - r * Math.sin(theirs), 2.6, ink);
    });
    say("slowest at top left, fastest at bottom right", 14, 532, "#8fa6c0", 12);
    say("white dot: the measured spin · coloured dot: this rule's, on average · dots drifting apart: wrong", 946, 532, "#8fa6c0", 12, "right");
    if (hover >= 0) {
      const gal = GALAXIES[hover]!, s = sheet[hover]!, x = Math.min(720, (hover % COLS) * W), y = TOP + Math.floor(hover / COLS) * H, ty = y > 100 ? y - 42 : y + H;
      g.fillStyle = "#0b1a2a"; g.fillRect(x, ty, 240, 40);
      say(`${gal.name} · ${(gal.far * KLY).toFixed(0)} million light years`, x + 8, ty + 16, "#e8f1ff", 13);
      say(`${s.rms.toFixed(1)}% off, ${s.mean < 0 ? "slow" : "fast"} on average · click to go in`, x + 8, ty + 33, s.rms <= LINE ? good : "#ff7a66", 12);
    }
    frame = requestAnimationFrame(paint);
  };
  root.append(c, bar, text); parent.append(root); label(); frame = requestAnimationFrame(paint);
  return () => { if (child) child(); else close(); };
}
