/** BEND SPACE: γ is how much mass curves space (general relativity: 1). Change it and watch that universe.
 *  Echo delay and light bending both scale as (1+γ)/2, the standard way alternatives to Einstein are tested.
 *  The picture is exaggerated about a hundred thousand times or more; the numbers are not. */
import { FONT, text } from "../game/render.js";

export const GAMMAS = [-1, 0, 1, 1.00003, 1.001, 3];
export const JUDGES = [{ name: "VIKING 1979", gamma: 1, err: 0.002 }, { name: "CASSINI 2003", gamma: 1.000021, err: 0.000023 }];
/** a measurement allows a universe within two of its quoted errors */
export const allows = (j: { gamma: number; err: number }, g: number): boolean => Math.abs(g - j.gamma) <= 2 * j.err;
/** starlight bending in arc seconds for a ray passing bR Sun radii from the centre */
export const bending = (bR: number, g: number): number => ((1 + g) / 2) * (4 * 1.32712440018e20 / (299792458 ** 2 * 6.957e8)) * (648000 / Math.PI) / bR;

export function warpVerdict(g: number): string {
  if (g === 1) return "This is our universe, as Einstein describes it.";
  const [v, c] = JUDGES.map((j) => allows(j, g));
  return v && c ? "This universe could be ours: no measurement here can tell them apart."
    : v ? "Viking would have believed this universe. Cassini rules it out."
    : "Not our universe: both measurements rule it out.";
}

/** time to reach each point of the path, for a signal slowed near the Sun (slowing exaggerated) */
function timeline(g: number, v: number): number[] {
  const t = [0];
  for (let i = 1; i <= 90; i++) { const u = -0.9 + (i - 0.5) * 0.02; t.push(t[i - 1] + 0.02 * (1 + (0.12 * (1 + g)) / Math.hypot(u, v))); }
  return t;
}
function where(t: number[], tau: number): number {
  const end = t[t.length - 1], s = tau <= end ? tau : Math.max(0, 2 * end - tau);
  let i = 1;
  while (i < t.length - 1 && t[i] < s) i++;
  return -0.9 + 0.02 * (i - 1 + Math.min(1, (s - t[i - 1]) / (t[i] - t[i - 1])));
}

export interface WarpScene { delayOurs: number; bR: number; near: number; target: string; index: number; shape: number; now: number }

export function drawWarp(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: WarpScene, button: (label: string, id: string, bx: number, by: number, bw: number, on?: boolean) => void): void {
  const g = GAMMAS[s.index], bright = "#e8f1ff", soft = "rgba(200,215,235,0.75)", amber = "#ffd278", teal = "#7fdbca";
  const cx = x + w / 2, cy = y + h * 0.36, vp = -0.2 - s.near * 0.07, shape = Math.max(-1, Math.min(2, s.shape));
  const P = (u: number, v: number): [number, number] => {
    const p = 1 + v * 0.2;
    return [cx + u * w * 0.4 * p, cy + v * h * 0.24 * p + shape * h * 0.03 / Math.sqrt(u * u + v * v + 0.04)];
  };
  const line = (pts: [number, number][], color: string): void => {
    c.strokeStyle = color; c.beginPath();
    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.stroke();
  };
  const dot = (p: [number, number], r: number, color: string): void => { c.fillStyle = color; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill(); };
  c.lineWidth = 1;
  // the fabric of space
  for (let k = -8; k <= 8; k++) {
    const a = k / 8, color = `rgba(150,120,255,${0.45 - Math.abs(a) * 0.28})`;
    line(Array.from({ length: 49 }, (_, i) => P(-1 + i / 24, a)), color);
    line(Array.from({ length: 49 }, (_, i) => P(a, -1 + i / 24)), color);
  }
  const sun = P(0, 0);
  dot(sun, 24, "rgba(255,190,90,0.15)"); dot(sun, 16, "rgba(255,200,100,0.45)"); dot(sun, 10, amber);
  // the signal's path, and two pulses sent together: ours and this universe's
  const path = Array.from({ length: 91 }, (_, i) => P(-0.9 + i * 0.02, vp));
  line(path, "rgba(127,219,202,0.8)");
  const ours = timeline(1, vp), here = timeline(g, vp), period = 2 * Math.max(ours[90], here[90]) + 0.6, tau = (s.now / 1600) % period;
  dot(P(where(ours, tau), vp), 7, "rgba(232,241,255,0.45)");
  dot(P(where(here, tau), vp), 4, amber);
  for (const [p, name] of [[path[0], "Earth"], [path[90], s.target]] as const) { dot(p, 5, bright); text(c, name, p[0], p[1] - 14, 10, soft, "center"); }

  c.font = `700 15px ${FONT}`;
  text(c, warpVerdict(g), x + 14, y + 22, 15, g === 1 ? teal : amber, "left", "700", w - 28);
  text(c, "REWRITE THE RULE: how much does mass curve space? (γ)", x + 14, y + 44, 10, soft, "left", "400", w - 28);
  const bw = Math.min(110, (w - 28) / GAMMAS.length);
  GAMMAS.forEach((q, i) => button(`γ ${q}`, `sun:w:${i}`, x + 14 + i * bw, y + 54, bw - 4, i === s.index));

  const delay = s.delayOurs * (1 + g) / 2, base = y + h - 126;
  c.fillStyle = "rgba(3,5,9,0.85)"; c.fillRect(x + 8, base - 14, w - 16, 112);
  const row = (i: number, str: string, color: string, weight = "400"): void => text(c, str, x + 16, base + i * 17, 11, color, "left", weight, w - 32);
  row(0, `Radio echo past the Sun at ${s.bR} R☉: ${delay.toFixed(2)} µs late (ours ${s.delayOurs.toFixed(2)})`, bright, "700");
  row(1, `Starlight on that path bends ${bending(s.bR, g).toFixed(5)}″ (ours ${bending(s.bR, 1).toFixed(5)}″)`, bright, "700");
  JUDGES.forEach((j, i) => row(2 + i, `${j.name}: ${allows(j, g) ? "ALLOWS this universe" : "RULES IT OUT"}  (measured γ − 1 = ${i ? "(2.1 ± 2.3)×10⁻⁵" : "0 ± 0.002"})`, allows(j, g) ? teal : amber));
  row(4, g === 1 ? "White halo: our signal. Amber: the signal in the universe you choose." : "Amber pulse: your universe. White halo: ours. Watch them separate.", soft);
  row(5, "Picture hugely exaggerated; numbers are not. γ ≠ 1 is an invented universe. No corona.", "rgba(180,200,220,0.6)");
  button("BACK TO THE BENCH", "sun:wback", x + 14, y + h - 26, 150);
  button("COPY LINK", "sun:link", x + 170, y + h - 26, 100);
}
