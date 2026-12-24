/** A non-spinning (Schwarzschild) black hole in front of an invented star field. Ray bending is integrated
 *  in units of GM/c². Backdrop depth and picture are illustrative; the shadow size is the real prediction. */
export const CRITICAL = 3 * Math.sqrt(3);
export const HOLES = [
  { name: "Sgr A*", mass: 4.297e6, pc: 8277, seen: 48.7, err: 7, what: "shadow estimate" },
  { name: "M87*", mass: 6.5e9, pc: 16.8e6, seen: 42, err: 3, what: "bright ring" },
];
export const SCALES = [0.5, 0.8, 1, 1.25, 2];
const unit = (t: number, m: number): number => (HOLES[t].mass * SCALES[m] * 1476.625) / (HOLES[t].pc * 3.0857e16) * 2.06265e11;
export const shadowUas = (t: number, m: number): number => 2 * CRITICAL * unit(t, m);
export const holeAllows = (t: number, m: number): boolean => Math.abs(shadowUas(t, m) - HOLES[t].seen) <= 2 * HOLES[t].err;

/** Total bending (radians) of a ray with impact parameter b; null if it falls in. */
export function deflection(b: number): number | null {
  if (b <= CRITICAL) return null;
  const f = (u: number): number => 1 / (b * b) - u * u + 2 * u * u * u;
  let lo = 0, hi = 1 / 3;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
  const n = 400;
  let sum = 0;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; sum += (2 * lo * t) / Math.sqrt(Math.max(1e-18, f(lo * (1 - t * t)))) / n; }
  return 2 * sum - Math.PI;
}

/** where the viewer has circled to, as a slide of the sky behind (µas); perPx is set by the last draw */
export const look = { x: 0, y: 0, perPx: 0.4 };
export function circle(dx: number, dy: number): void { look.x -= dx * look.perPx; look.y -= dy * look.perPx; }
const W = 320, H = 180, SPAN = 220, DEPTH = 20;
let cache: { key: string; map: Float32Array; canvas: HTMLCanvasElement } | null = null;
function lensed(t: number, m: number, now: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const key = `${t}${m}`, th = unit(t, m);
  if (cache?.key !== key) {
    const map = new Float32Array(W * H * 2), table = new Map<number, number | null>();
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const ax = (px - W / 2 + 0.5) * SPAN / W, ay = (py - H / 2 + 0.5) * SPAN / W, r = Math.hypot(ax, ay), step = Math.round(r * 8);
      if (!table.has(step)) table.set(step, deflection(step / 8 / th));
      const a = table.get(step)!, k = a === null ? NaN : (r / th - a * DEPTH) * th / r;
      map[(py * W + px) * 2] = ax * k; map[(py * W + px) * 2 + 1] = ay * k;
    }
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    cache = { key, map, canvas };
  }
  const g = cache.canvas.getContext("2d")!, img = g.createImageData(W, H), d = img.data, drift = now / 90;
  const near = (v: number, gap: number): number => Math.abs(((v % gap) + gap) % gap - gap / 2);
  for (let i = 0; i < W * H; i++) {
    let x = cache.map[i * 2], y = cache.map[i * 2 + 1];
    d[i * 4 + 3] = 255;
    if (Number.isNaN(x)) continue;
    x += drift + look.x; y += look.y;
    const cell = Math.sin(Math.floor(x / 14) * 127.1 + Math.floor(y / 14) * 311.7) * 43758.5453, seed = cell - Math.floor(cell);
    const star = seed > 0.55 && Math.hypot(near(x, 14), near(y, 14)) < 1 + seed * 1.6, line = near(x, 44) < 0.7 || near(y, 44) < 0.7;
    d[i * 4] = star ? 255 : line ? 40 : 4; d[i * 4 + 1] = star ? 220 : line ? 110 : 7; d[i * 4 + 2] = star ? 160 : line ? 120 : 16;
  }
  g.putImageData(img, 0, 0);
  return cache.canvas;
}

export function drawHole(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: { target: number; scale: number; now: number },
  button: (label: string, id: string, bx: number, by: number, bw: number, on?: boolean) => void): { x: number; y: number; w: number; h: number } {
  const hole = HOLES[s.target], ok = holeAllows(s.target, s.scale), amber = "#ffd278", teal = "#7fdbca";
  const say = (str: string, ty: number, size: number, color: string, weight = "400"): void => {
    c.font = `${weight} ${size}px system-ui, sans-serif`; c.fillStyle = color; c.textAlign = "left"; c.fillText(str, x + 14, ty, w - 28);
  };
  const tall = Math.max(120, h - 190), vw = Math.min(w - 16, tall * W / H), vh = vw * H / W, vx = x + (w - vw) / 2, vy = y + 86;
  look.perPx = SPAN / vw;
  const picture = lensed(s.target, s.scale, s.now);
  if (picture) c.drawImage(picture, vx, vy, vw, vh);
  c.strokeStyle = "#e8f1ff"; c.lineWidth = 1; c.setLineDash([5, 5]); c.beginPath(); c.arc(vx + vw / 2, vy + vh / 2, hole.seen / 2 * vw / SPAN, 0, 7); c.stroke(); c.setLineDash([]);
  say(`${hole.name} at ${SCALES[s.scale]}× its measured mass: shadow ${shadowUas(s.target, s.scale).toFixed(1)} µas`, y + 22, 15, ok ? teal : amber, "700");
  const bw = Math.min(84, (w - 40) / 7);
  HOLES.forEach((q, i) => button(q.name, `sun:bh:${i}`, x + 14 + i * bw, y + 34, bw - 4, i === s.target));
  SCALES.forEach((q, i) => button(`MASS ${q}×`, `sun:bm:${i}`, x + 26 + (i + 2) * bw, y + 34, bw - 4, i === s.scale));
  say(`Event Horizon Telescope ${hole.what} (dashed): ${hole.seen} ± ${hole.err} µas. ${ok ? "ALLOWS this mass" : "RULES IT OUT"} at 2σ.`, y + 74, 11, ok ? teal : amber, "700");
  say("Drag the picture to circle the hole.", y + h - 56, 11, "#e8f1ff", "700");
  say("Einstein gravity, no spin, no glowing gas. Ring and shadow agree only to ~10%. Stars and grid are invented.", y + h - 42, 10, "rgba(180,200,220,0.7)");
  button("FLY IN", `sun:fly:${s.target}`, x + w - 124, y + h - 68, 110, true);
  button("BACK TO THE ECLIPSE", "sun:sky", x + 14, y + h - 26, 160);
  button("COPY LINK", "sun:link", x + 180, y + h - 26, 100);
  return { x: vx, y: vy, w: vw, h: vh };
}
