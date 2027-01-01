/** A shelter where time does not turn back. The mind inside keeps its memory through a rewind, tells what it
 *  remembers, and every mind that hears it judges each claim by what actually reaches it. */
import type { World, Mind } from "./habitat.js";
import { drag } from "./patch.js";

export type Kind = "call" | "deed" | "voice";
export interface Lived { k: Kind; x: number; y: number; t: number }
/** judged: by mind index; true came to pass, false did not, null it could not tell */
export interface Claim extends Lived { judged: Record<number, boolean | null>; ok?: boolean; end?: number }
export interface Haven { x: number; y: number; r: number; who: number }
/** from: the instant the world went back to; heard: the other minds the witness's words have reached */
export interface Witness { who: number; from: number; claims: Claim[]; heard: number[] }
declare module "./habitat.js" {
  interface World { haven?: Haven; witness?: Witness }
  interface Mind { lived?: Lived[]; once?: boolean }
  interface Pulse { vision?: number }
}
type Muse = (m: Mind, s: string) => void;
type Blocked = (w: World, p: { x: number; y: number; t0: number }, x: number, y: number) => boolean;

export const RADIUS = 60, OPEN = 20, DRAIN = 3, REACH = 200, WHEN = 2.5, PLACE = 70;

/** the mind your hand can close a shelter around: near, and in front of you */
export function within(w: World, x: number, y: number, yaw: number): number {
  let best = -1, near = REACH;
  w.minds.forEach((m, i) => {
    const d = Math.hypot(m.x - x, m.y - y);
    if (m.trip || d >= near || (m.x - x) * Math.cos(yaw) + (m.y - y) * Math.sin(yaw) < d * 0.5) return;
    best = i; near = d;
  });
  return best;
}

export function shelter(w: World, x: number, y: number, yaw: number, muse: Muse): string {
  if (w.haven) { delete w.haven; return "You let the shelter go."; }
  if (w.you?.w) return "Return (T) first. A shelter stands on the ground.";
  const i = within(w, x, y, yaw), energy = w.energy ?? 100;
  if (i < 0) return "Walk up to a mind and face it, then K.";
  if (energy < OPEN) return `A shelter takes ${OPEN} energy. You have ${energy.toFixed(0)}.`;
  const m = w.minds[i]!;
  // whatever it was carrying stays where it is
  if (m.haul) { for (const p of w.posts ?? []) if (p.held === i) delete p.held; delete m.haul; m.hauled = w.t; }
  w.energy = energy - OPEN;
  w.haven = { x: m.x, y: m.y, r: RADIUS, who: i };
  muse(m, "the air closes round me. It is still here");
  return `${m.name} is sheltered. Time cannot turn back there.`;
}

/** a shelter costs energy for as long as it stands */
export function drain(w: World, dt: number, muse: Muse): void {
  const h = w.haven;
  if (!h) return;
  w.energy = Math.max(0, (w.energy ?? 100) - DRAIN * dt);
  if (w.energy > 0) return;
  delete w.haven;
  muse(w.minds[h.who]!, "the shelter gave out");
}

/** what a mind lived through that depended on someone's choice */
export function perceive(w: World, m: Mind, e: Lived): void {
  m.lived = [...(m.lived ?? []).filter((q) => w.t - q.t < 30).slice(-11), e];
}

/** what stays with a mind that did not go back; all else about it is as it was */
const KEPT = ["x", "y", "heading", "log", "belief", "seen", "doubt", "teller", "trust", "map", "beyond", "knows", "depth4", "turns", "forks", "once"] as const;

/** your latest two deeds it lived through, and the latest voice of the thing */
function recall(m: Mind, from: number): Claim[] {
  const lived = (m.lived ?? []).filter((e) => e.t > from).sort((a, b) => a.t - b.t);
  const yours = lived.filter((e) => e.k !== "voice").reduce<Lived[]>((all, e) =>
    all.some((q) => q.k === e.k && Math.abs(q.t - e.t) < 1.5) ? all : [...all, e], []);
  return [...yours.slice(-2), ...lived.filter((e) => e.k === "voice").slice(-1)]
    .sort((a, b) => a.t - b.t).map((e) => ({ ...e, judged: {} }));
}

/** apply the shelter to the past being restored; true if a mind came through with its memory */
export function hold(back: World, now: World, muse: (w: World) => Muse): boolean {
  const h = now.haven;
  delete back.haven;
  if (!h) return false;
  // your hand does not turn back: the shelter's cost stays spent
  back.energy = now.energy;
  const i = h.who, m = now.minds[i]!;
  if (m.trip || Math.hypot(m.x - h.x, m.y - h.y) > h.r) { back.haven = { ...h }; return false; }
  const then = back.minds[i]! as unknown as Record<string, unknown>, mine = m as unknown as Record<string, unknown>;
  for (const k of KEPT) if (mine[k] === undefined) delete then[k]; else then[k] = structuredClone(mine[k]);
  const kept = back.minds[i]!;
  for (const p of back.posts ?? []) if (p.held === i) delete p.held;
  for (const k of ["probe", "hush", "two", "odd", "haul", "seek", "warned", "ahead", "asked", "trip", "w", "vanished", "met", "twin", "lived", "know"] as const) delete kept[k];
  const claims = recall(m, back.t);
  back.witness = { who: i, from: back.t, claims, heard: [] };
  back.pulses = back.pulses.filter((p) => p.vision === undefined);
  back.pulses.push({ x: kept.x, y: kept.y, t0: back.t, r: 0, yours: false, heard: [i], vision: i });
  muse(back)(kept, "the world went back. I did not");
  if (!claims.length) muse(back)(kept, "nothing I can foretell happened in it");
  return true;
}

/** the witness's words reach another mind */
export function told(w: World, j: number, m: Mind, who: number, muse: Muse): void {
  const v = w.witness;
  if (!v || v.who !== who || j === who || v.heard.includes(j) || !v.claims.length) return;
  v.heard.push(j);
  muse(m, `${w.minds[who]!.name} tells what has not happened yet`);
}

/** each mind that holds a claim checks it against what has reached it */
export function judge(w: World, blocked: Blocked, muse: Muse): void {
  const v = w.witness;
  if (!v) return;
  const name = w.minds[v.who]!.name;
  for (const c of v.claims) for (const j of [v.who, ...v.heard]) {
    const m = w.minds[j]!;
    if (c.judged[j] !== undefined || m.trip) continue;
    const came = !!m.lived?.some((e) => e.k === c.k && e.t >= v.from && Math.abs(e.t - c.t) <= WHEN && Math.hypot(e.x - c.x, e.y - c.y) <= PLACE);
    const sig = { x: c.x, y: c.y, t0: c.t };
    if (!came && w.t < c.t + WHEN + 0.5 + (Math.hypot(m.x - c.x, m.y - c.y) + drag(w, sig, m.x, m.y)) / w.speed) continue;
    if (!came && blocked(w, sig, m.x, m.y)) { c.judged[j] = null; if (j === v.who) c.end = w.t; continue; }
    c.judged[j] = came;
    if (c.ok === undefined || j === v.who) { c.ok = came; c.end = w.t; }
    if (j === v.who) {
      if (came) muse(m, "it happened, as I remember it");
      else if (m.once) muse(m, "not this time. That was one way");
      else { m.once = true; muse(m, "it did not. I remember only one world"); }
    } else {
      (m.trust ??= [0.5, 0.5, 0.5, 0.5])[v.who] = Math.max(0, Math.min(1, (m.trust[v.who] ?? 0.5) + (came ? 0.25 : -0.25)));
      muse(m, came ? `${name} knew it before it happened` : `${name} said it would. It did not`);
    }
  }
  if (v.claims.every((c) => c.end !== undefined && w.t - c.end > 12)) delete w.witness;
}

/** the claim a mind would act on: something you did before something the thing did */
export function next(v: Witness, j: number): Claim | undefined {
  const open = v.claims.filter((c) => c.judged[j] === undefined);
  return open.find((c) => c.k !== "voice") ?? open[0];
}
/** a mind that has been shown right once, and never wrong, is followed */
export const follows = (v: Witness, j: number): boolean =>
  v.heard.includes(j) && v.claims.some((c) => c.judged[j] === true) && !v.claims.some((c) => c.judged[j] === false);

/** unasked, the witness goes to be where it remembers; returns its pace */
export function act(w: World, m: Mind, i: number, dt: number): number | undefined {
  const v = w.witness, own = v?.who === i;
  const c = v && (own || follows(v, i)) ? next(v, i) : undefined;
  if (!c) return w.haven?.who === i ? 0 : undefined; // inside, it keeps still
  if (own && m.once) return 0; // it has learned to wait and see
  const far = Math.hypot(c.x - m.x, c.y - m.y);
  m.heading = Math.atan2(c.y - m.y, c.x - m.x);
  return far > (own ? 110 : 140) ? (own ? 75 : 45) * dt : 0;
}
