// ROOM FOR DOUBT: move each galaxy inside its published errors. Fixed before any result was seen, same for every rule:
//   free per galaxy: distance, tilt (Gaussian, SPARC errors) and star weight (0.1 dex, Li et al. 2018), none past 3 errors;
//   smallest  points × (rms miss / 10%)² + (errors strayed)². Survival is still rms miss of LINE or less.
//   Starting at "as published" costs nothing, so a galaxy that survived before cannot break.
import { ERRORS } from "./errors-data.js";
import { ruled, KLY } from "./galaxy.js";
import { GALAXIES, LINE, STARS, judged, fitted, bestHalo, halo, type Galaxy, type Halo, type Score } from "./every.js";

/** errors strayed from published: distance, tilt, star weight */
export type Move = readonly [number, number, number];
export function placed(g: Galaxy, [zd, zi, zs]: Move): { far: number; tilt: number; x: number; fast: number; stars: number } {
  const [eD, inc, eInc] = ERRORS[g.name]!, sin = (a: number): number => Math.sin(a * Math.PI / 180);
  const far = Math.max(0.3 * g.far, g.far + zd * eD), tilt = Math.min(90, Math.max(15, inc + zi * eInc));
  return { far, tilt, x: far / g.far, fast: sin(inc) / sin(tilt), stars: 10 ** (0.1 * zs) };
}
/** each judged point after the move: radius, measured speed, visible speed² */
export function points(g: Galaxy, m: Move, stars: number): { r: number; v: number; s: number }[] {
  const p = placed(g, m), k = STARS[stars]![1] * p.stars, sq = (a: number): number => a * Math.abs(a);
  return g.rows.filter(judged).map((q) => ({ r: q[0] * p.x, v: q[1] * p.fast, s: p.x * Math.max(0, sq(q[3]) + k * (0.5 * sq(q[4]) + 0.7 * sq(q[5]))) }));
}
export function missed(g: Galaxy, m: Move, held: number, amount: number, stars: number, h?: Halo): Score {
  const d = points(g, m, stars).map((p) => ruled(p.r, p.s, () => halo(p.r, h!), held, amount) / p.v - 1);
  return { rms: 100 * Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length), mean: 100 * d.reduce((a, v) => a + v, 0) / d.length };
}
export interface Best extends Score { move: Move; halo: Halo | undefined }
export function best(g: Galaxy, held: number, amount: number, stars: number): Best {
  const n = g.rows.filter(judged).length, move: [number, number, number] = [0, 0, 0];
  let h = held === 1 ? fitted(g, stars) : undefined;
  const cost = (m: Move): number => n * (missed(g, m, held, amount, stars, h).rms / 10) ** 2 + m[0] ** 2 + m[1] ** 2 + m[2] ** 2;
  // dark matter also refits its halo to the moved galaxy, so the two take turns
  for (let turn = 0; turn < (held === 1 ? 3 : 1); turn++) {
    if (turn) { const next = bestHalo(points(g, move, stars)), was = cost(move), old = h; h = next; if (cost(move) > was) h = old; }
    let least = cost(move);
    for (let step = 1; step > 0.02; step /= 2) for (let moved = true; moved;) {
      moved = false;
      for (let a = 0; a < 3; a++) for (const way of [step, -step]) {
        const t: [number, number, number] = [...move]; t[a] = Math.max(-3, Math.min(3, t[a]! + way));
        const c = cost(t);
        if (c < least - 1e-9) { least = c; move[a] = t[a]!; moved = true; }
      }
    }
  }
  return { ...missed(g, move, held, amount, stars, h), move, halo: h };
}
const done = new Map<string, Best[]>();
export function doubted(held: number, amount: number, stars: number): Best[] {
  const key = `${held}/${held === 0 ? 1 : amount}/${stars}`;
  let s = done.get(key);
  if (!s) done.set(key, s = GALAXIES.map((g) => best(g, held, amount, stars)));
  return s;
}

/** step inside one galaxy and move it yourself */
export function openBench(parent: HTMLElement, g: Galaxy, held: number, amount: number, stars: number, watch: () => void, gone: () => void): () => void {
  const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div");
  root.style.cssText = "position:absolute;inset:0;z-index:65;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:8px;overflow:auto";
  c.width = 960; c.height = 440; c.style.cssText = "width:min(960px,100%,140vh);flex:none;border:1px solid #24405a";
  bar.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center";
  const found = best(g, held, amount, stars), move: [number, number, number] = [0, 0, 0];
  let h = held === 1 ? fitted(g, stars) : undefined;
  const draw = (): void => {
    const x = c.getContext("2d")!, now = points(g, move, stars), p = placed(g, move), s = missed(g, move, held, amount, stars, h);
    // fixed axes, so that moving the galaxy is seen as movement
    const all = [[0, 0, 0], found.move].flatMap((m) => points(g, m as Move, stars));
    const R = 1.25 * Math.max(...all.map((q) => q.r)), V = 1.4 * Math.max(...all.map((q) => q.v));
    const X = (r: number): number => 50 + 890 * Math.min(1.05, r / R), Y = (v: number): number => 400 - 330 * Math.min(1.1, v / V);
    const say = (t: string, a: number, b: number, ink: string, size = 14): void => { x.fillStyle = ink; x.font = `${size}px system-ui,sans-serif`; x.fillText(t, a, b); };
    x.fillStyle = "#02040a"; x.fillRect(0, 0, 960, 440);
    const line = (ink: string, of: (q: { r: number; v: number; s: number }) => number): void => {
      x.strokeStyle = ink; x.lineWidth = 2; x.beginPath();
      now.forEach((q, i) => i ? x.lineTo(X(q.r), Y(of(q))) : x.moveTo(X(q.r), Y(of(q)))); x.stroke();
    };
    line("#8fa6c0", (q) => Math.sqrt(q.s));
    line(s.rms <= LINE ? "#8dffc8" : "#ff7a66", (q) => ruled(q.r, q.s, () => halo(q.r, h!), held, amount));
    x.fillStyle = "#ffffff"; for (const q of now) { x.beginPath(); x.arc(X(q.r), Y(q.v), 3.5, 0, 2 * Math.PI); x.fill(); }
    say(`${g.name}: ${s.rms.toFixed(1)}% off — ${s.rms <= LINE ? "SURVIVES" : "BREAKS"}`, 16, 28, s.rms <= LINE ? "#8dffc8" : "#ff7a66", 20);
    say(`${(p.far * KLY).toFixed(0)} million light years · tilted ${p.tilt.toFixed(0)}° · stars ×${p.stars.toFixed(2)}`, 16, 50, "#e8f1ff");
    say(`errors strayed: distance ${move[0].toFixed(1)}, tilt ${move[1].toFixed(1)}, stars ${move[2].toFixed(1)} (past 2 is a stretch)`, 16, 68, "#8fa6c0", 12);
    say("white: measured speed · coloured: this rule · grey: visible matter alone", 16, 428, "#8fa6c0", 12);
    say(`distance from centre, up to ${(R * KLY).toFixed(0)} thousand light years · height: speed, up to ${V.toFixed(0)} km/s`, 440, 428, "#8fa6c0", 12);
  };
  const sliders = (["DISTANCE", "TILT", "STAR WEIGHT"] as const).map((name, a) => {
    const l = document.createElement("label"), i = document.createElement("input");
    i.type = "range"; i.min = "-3"; i.max = "3"; i.step = "0.01"; i.value = "0"; i.setAttribute("aria-label", name);
    i.oninput = () => { move[a] = Number(i.value); draw(); };
    l.append(name + " ", i); bar.append(l); return i;
  });
  const button = (label: string, act: () => void): void => {
    const b = document.createElement("button"); b.textContent = label;
    b.style.cssText = "font:13px system-ui,sans-serif;padding:6px 10px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
    b.onclick = () => { b.blur(); act(); }; bar.append(b);
  };
  const set = (m: Move, to: Halo | undefined): void => { m.forEach((v, a) => { move[a] = v; sliders[a]!.value = String(v); }); h = to; draw(); };
  const close = (): void => { root.remove(); gone(); };
  button("AS PUBLISHED", () => set([0, 0, 0], held === 1 ? fitted(g, stars) : undefined));
  button("BEST WITHIN ERRORS", () => set(found.move, found.halo));
  button("WATCH IT TURN", () => { close(); watch(); });
  button("BACK TO THE FIELD", close);
  root.append(c, bar); parent.append(root); draw();
  return close;
}
