// The engine between worlds: a second reality with one law changed (energy gathers), and two minds that draw work from the difference.
export const TOTAL = 400, STEP = 0.1, TURN = 0.5;
export type Rule = "learned" | "always" | "random";
export interface Engine {
  a: number; A: number; b: number; B: number; light: number; // near mouth, near sea, far mouth, far sea, work held
  open: boolean; sign: number; seen: number; got: number; done: number; t: number; left: number; seed: number;
  signs: number[][]; acts: number[][]; // dweller: far level -> sign. born mind: sign -> shut or open
}

export const forkEngine = (seed = 1): Engine => ({
  a: 10, A: 190, b: 10, B: 190, light: 0, open: false, sign: 0, seen: 0, got: 0, done: 0, t: 0, left: 0, seed: seed >>> 0 || 1,
  signs: [[2, 2, 2], [2, 2, 2], [2, 2, 2]], acts: [[2, 2], [2, 2], [2, 2]],
});

const rnd = (e: Engine): number => (e.seed = (Math.imul(e.seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const pick = (e: Engine, q: number[]): number => {
  if (rnd(e) < 0.03) return Math.floor(rnd(e) * q.length);
  const top = Math.max(...q), best = q.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
  return best[Math.floor(rnd(e) * best.length)]!;
};

function decide(e: Engine, rule: Rule): void {
  if (rule === "learned" && e.t > 0) {
    // each learns only from what arrived: the work, less what holding the passage cost
    const r = e.got - (e.open ? 1 : 0), s = e.signs[e.seen]!, m = e.acts[e.sign]!, o = e.open ? 1 : 0;
    s[e.sign]! += 0.08 * (r - s[e.sign]!); m[o]! += 0.08 * (r - m[o]!);
  }
  e.got = 0;
  e.seen = e.b < 45 ? 0 : e.b < 80 ? 1 : 2; // only the dweller sees the far mouth
  e.sign = pick(e, e.signs[e.seen]!);
  e.open = rule === "always" ? true : rule === "random" ? rnd(e) < 0.5 : pick(e, e.acts[e.sign]!) === 1;
}

export function turnEngine(e: Engine, dt: number, rule: Rule = "learned"): void {
  for (e.left += Math.min(dt, 5); e.left >= STEP; e.left -= STEP) {
    if (Math.round(e.t / STEP) % Math.round(TURN / STEP) === 0) decide(e, rule);
    e.t += STEP;
    // near law: energy spreads from the mouth. far law: it gathers into the mouth.
    const spread = (e.a - e.A / 20) * 0.8 * STEP; e.a -= spread; e.A += spread;
    const gather = e.B * 0.14 * Math.max(0, 1 - e.b / 110) * STEP; e.B -= gather; e.b += gather;
    // the far law also draws the near sea back across the seam, slowly
    const seep = e.A * 0.07 * STEP; e.A -= seep; e.B += seep;
    if (e.open) {
      const head = e.b - e.a;
      if (head > 0) {
        const flow = head * 2 * STEP, work = flow * Math.min(0.9, Math.max(0, head - 40) / 50);
        e.b -= flow; e.a += flow - work; e.light += work; e.got += work; e.done += work;
      }
    }
    const fade = e.light * 0.03 * STEP; e.light -= fade; e.A += fade;
  }
}

export const total = (e: Engine): number => e.a + e.A + e.b + e.B + e.light;

export function paintEngine(g: CanvasRenderingContext2D, e: Engine, W: number, H: number): void {
  const w = Math.min(340, W - 24), h = 170, x = W - w - 12, y = H - h - 12, mid = x + w / 2, cy = y + 95;
  g.save();
  g.fillStyle = "rgba(5,8,20,0.9)"; g.fillRect(x, y, w, h);
  g.font = "12px monospace"; g.textAlign = "center";
  g.fillStyle = "#9fb0e8"; g.fillText("THE ENGINE BETWEEN WORLDS", mid, y + 16);
  g.fillText("here: spreads", x + w * 0.22, y + 32); g.fillText("there: gathers", x + w * 0.78, y + 32);
  const dots = (n: number, cx: number, r: number, tone: string, drift: number): void => {
    g.fillStyle = tone;
    for (let i = 0; i < n; i++) { const q = i * 2.4 + e.t * drift, d = r * Math.sqrt((i + 1) / (n + 1)); g.fillRect(cx + Math.cos(q) * d - 1.5, cy + Math.sin(q) * d - 1.5, 3, 3); }
  };
  const lm = x + w * 0.34, rm = x + w * 0.66;
  dots(Math.round(e.A / 5), x + w * 0.18, 52, "#3cf2d0", 0.15); dots(Math.round(e.B / 5), x + w * 0.82, 52, "#c58cff", -0.15);
  dots(Math.round(e.a / 3), lm, 22, "#3cf2d0", 0.6); dots(Math.round(e.b / 3), rm, 4 + 20 * (1 - e.b / 130), "#c58cff", -0.9);
  g.strokeStyle = e.open ? "#ffd166" : "#3a4266"; g.lineWidth = e.open ? 3 : 1;
  g.beginPath(); g.moveTo(lm, cy); g.lineTo(rm, cy); g.stroke();
  // the bloom lives only on work: neither world alone can light it
  const petals = Math.min(12, Math.floor(e.light / 6));
  g.fillStyle = "#ffd166";
  for (let i = 0; i < petals; i++) { const q = (i / 12) * Math.PI * 2 + e.t * 0.4; g.beginPath(); g.ellipse(mid + Math.cos(q) * 13, cy + Math.sin(q) * 13, 8, 3, q, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.arc(mid, cy, petals ? 4 + petals / 3 : 2, 0, Math.PI * 2); g.fill();
  g.fillText(`dweller ${["◇", "△", "○"][e.sign]}  mind: ${e.open ? "open" : "shut"}  work ${e.done.toFixed(0)}`, mid, y + h - 8);
  g.restore();
}
