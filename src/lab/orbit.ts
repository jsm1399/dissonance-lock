// A planet around their mass. Newtonian pull 1/r^(dim-1); units where a circle of radius 1 has speed 1.
export type Fate = "holds" | "fell" | "flew" | "wide";
export const NEAR = 0.2, FAR = 2.5, SPAN = 10 * Math.PI;
export interface Orbit { path: Array<[number, number]>; fate: Fate; time: number; }
export function orbit(dim: number, speed: number): Orbit {
  const dt = 0.002, path: Orbit["path"] = [[1, 0]];
  let x = 1, y = 0, vx = 0, vy = speed, k = -1, ax = k, ay = 0, fate: Fate = "holds", n = 0;
  // The exact circle is drawn exactly: in 4D and 5D rounding error alone would tip it over.
  if (speed === 1) return { path: Array.from({ length: 786 }, (_, i): [number, number] => [Math.cos(i * SPAN / 785), Math.sin(i * SPAN / 785)]), fate, time: SPAN };
  const bound = dim === 2 || (dim === 3 && speed < Math.SQRT2);
  while (n * dt < SPAN && fate === "holds") {
    x += vx * dt + ax * dt * dt / 2; y += vy * dt + ay * dt * dt / 2;
    const r = Math.hypot(x, y); k = -1 / Math.pow(r, dim);
    vx += (ax + k * x) * dt / 2; vy += (ay + k * y) * dt / 2; ax = k * x; ay = k * y; n++;
    if (r < NEAR) fate = "fell"; else if (r > FAR) fate = bound ? "wide" : "flew";
    if (n % 20 === 0 || fate !== "holds") path.push([x, y]);
  }
  return { path, fate, time: n * dt };
}
export function drawOrbit(g: CanvasRenderingContext2D, o: Orbit, part: number, trails: Array<Orbit["path"]> = []): void {
  const size = g.canvas.width, c = size / 2, s = c / FAR, last = Math.floor(part * (o.path.length - 1));
  g.clearRect(0, 0, size, size);
  g.setLineDash([4, 5]); g.strokeStyle = "#5a6b80"; g.lineWidth = 1;
  g.beginPath(); g.arc(c, c, s, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
  g.fillStyle = "#ffd278"; g.beginPath(); g.arc(c, c, NEAR * s, 0, 2 * Math.PI); g.fill();
  g.strokeStyle = "rgba(127,219,202,0.3)"; g.lineWidth = 1;
  for (const t of trails) { g.beginPath(); for (const [x, y] of t) g.lineTo(c + x * s, c - y * s); g.stroke(); }
  g.strokeStyle = "#7fdbca"; g.lineWidth = 1.5; g.beginPath();
  for (let i = 0; i <= last; i++) g.lineTo(c + o.path[i]![0] * s, c - o.path[i]![1] * s);
  g.stroke();
  const [x, y] = o.path[last]!;
  g.fillStyle = "#fff"; g.beginPath(); g.arc(c + x * s, c - y * s, 5, 0, 2 * Math.PI); g.fill();
}
export function fateLine(o: Orbit, part: number): string {
  if (part < 1) return "Watching…";
  const turns = (o.time / (2 * Math.PI)).toFixed(1);
  if (o.fate === "wide") return `SWINGS PAST THE CHART after ${turns} orbit periods, but is still bound and would return`;
  return o.fate === "holds" ? `HELD for ${turns} orbit periods` : `${o.fate === "fell" ? "FELL IN" : "FLEW OFF"} after ${turns} orbit periods`;
}
