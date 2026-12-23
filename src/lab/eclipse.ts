/** Eclipse sky: where stars appear around a hidden Sun when mass curves space by γ. Shifts are computed
 *  from (1+γ)/2 × the limb value; the drawing exaggerates them ×EXAGGERATION. Errors are standard errors. */
import { GAMMAS, bending } from "./warp.js";

export const EXAGGERATION = 800;
export const PLATES = [
  { name: "Sobral 1919", value: 1.98, err: 0.18 },
  { name: "Príncipe 1919", value: 1.61, err: 0.45 },
  { name: "Van Biesbroeck 1952", value: 1.7, err: 0.1 },
];
export const plateAllows = (p: { value: number; err: number }, g: number): boolean => Math.abs(bending(1, g) - p.value) <= 2 * p.err;

/** Invented star field: [distance in solar radii, angle]. */
const STARS: [number, number][] = [[1.4, -2.6], [1.6, 0.4], [1.9, 2.2], [2.2, -1.1], [2.5, 3.0], [2.8, 1.3], [3.1, -0.3], [3.4, -2.0], [3.8, 0.9], [4.2, 2.6], [4.5, -1.5], [2.1, -0.1]];

export function drawSky(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: { index: number; shape: number; now: number },
  button: (label: string, id: string, bx: number, by: number, bw: number, on?: boolean) => void): void {
  const g = GAMMAS[s.index], amber = "#ffd278", teal = "#7fdbca", bright = "#e8f1ff", soft = "rgba(200,215,235,0.75)";
  const say = (str: string, tx: number, ty: number, size: number, color: string, weight = "400"): void => {
    c.font = `${weight} ${size}px system-ui, sans-serif`; c.fillStyle = color; c.textAlign = "left"; c.fillText(str, tx, ty, x + w - tx - 8);
  };
  const disc = (px: number, py: number, r: number, color: string | CanvasGradient): void => { c.fillStyle = color; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill(); };
  const top = y + 92, tall = Math.max(120, h - 250), cx = x + w / 2, cy = top + tall / 2, R = Math.min(w / 11, tall / 8);
  c.save(); c.beginPath(); c.rect(x, top, w, tall); c.clip();
  c.fillStyle = "#03050b"; c.fillRect(x, top, w, tall);
  const glow = c.createRadialGradient(cx, cy, R, cx, cy, R * 3);
  glow.addColorStop(0, "rgba(235,240,255,0.55)"); glow.addColorStop(1, "rgba(235,240,255,0)");
  disc(cx, cy, R * 3, glow); disc(cx, cy, R * 1.02, "#000");
  // Blink between the night plate (no Sun) and the eclipse plate.
  const k = Math.max(0, Math.min(1, 0.5 - Math.cos(s.now / 700) * 0.9)), mix = (1 + s.shape) / 2;
  for (const [r, a] of STARS) {
    const shift = EXAGGERATION * bending(r, 1) * mix / 959.6, at = (d: number): [number, number] => [cx + Math.cos(a) * d * R, cy + Math.sin(a) * d * R];
    const [tx, ty] = at(r), [sx, sy] = at(r + shift * k), [ex, ey] = at(r + shift);
    c.strokeStyle = "rgba(127,219,202,0.7)"; c.lineWidth = 1; c.beginPath(); c.arc(tx, ty, 4, 0, 7); c.moveTo(tx, ty); c.lineTo(ex, ey); c.stroke();
    disc(sx, sy, 2.6, amber);
  }
  c.restore();
  const yours = bending(1, g);
  say(`A star at the Sun's edge moves ${yours.toFixed(3)}″ (ours ${bending(1, 1).toFixed(3)}″)`, x + 14, y + 22, 15, g === 1 ? teal : amber, "700");
  say(`Ring: the star with no Sun. Dot: during the eclipse. Shift drawn ×${EXAGGERATION}; star field invented.`, x + 14, y + 44, 10, soft);
  const bw = Math.min(110, (w - 28) / GAMMAS.length);
  GAMMAS.forEach((q, i) => button(`γ ${q}`, `sun:w:${i}`, x + 14 + i * bw, y + 54, bw - 4, i === s.index));
  // Real plates against your universe, on one arcsecond scale (bars span two standard errors).
  const base = top + tall + 20, left = x + 170, span = Math.max(80, w - 290), at = (v: number): number => left + Math.min(v, 3.6) / 3.6 * span;
  PLATES.forEach((p, i) => {
    const py = base + i * 22, ok = plateAllows(p, g);
    say(p.name, x + 14, py + 4, 11, bright, "700");
    c.strokeStyle = ok ? teal : "rgba(200,215,235,0.6)"; c.lineWidth = 2; c.beginPath(); c.moveTo(at(p.value - 2 * p.err), py); c.lineTo(at(p.value + 2 * p.err), py); c.stroke();
    disc(at(p.value), py, 3, bright);
    say(ok ? "ALLOWS" : "RULES OUT", left + span + 12, py + 4, 11, ok ? teal : amber, "700");
  });
  c.fillStyle = amber; c.fillRect(at(yours) - 1, base - 10, 2, 64);
  say("Amber line: your universe. Real measurements; 2σ bars.", x + 14, base + 70, 10, soft);
  button("BACK TO SPACE", "sun:ground", x + 14, y + h - 26, 150);
  button("COPY LINK", "sun:link", x + 170, y + h - 26, 100);
}
