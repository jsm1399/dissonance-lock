/** Laws that are written, not chosen: a mind joins small parts, tries them, keeps what reaches its senses, and carries the law out. */
import type { World, Mind } from "./habitat.js";
import { belief, LAMP } from "./rivals.js";

export type Sense = "stone" | "near" | "call" | "light" | "ring" | "beat";
export type Deed = "light" | "throw" | "draw" | "ring" | "slow" | "again";
export type Twist = "" | "not" | "late" | "third";
export interface Clause { when: Sense; twist: Twist; does: Deed }
export interface Site {
  x: number; y: number; law: Clause[]; stone: [number, number]; lit: number; slow: number; turn: number; rings: number[];
  was: boolean[]; count: number[]; due: number[]; at: number[]; n: number[]; did: Deed[]; beat: number; called: number; back: number;
}
export interface Scribe {
  who: number; critic: number; stage: "try" | "amend" | "carry" | "out" | "held" | "gone";
  since: number; tries: number; site: Site; kept: Clause[]; score: number; say: string;
}
declare module "./habitat.js" { interface World { scribe?: Scribe } }

export const STUDY: [number, number] = [500, 440];
export const REACH = 55, TRIAL = 9;
const SENSES: Sense[] = ["stone", "near", "call", "light", "ring", "beat"];
const DEEDS: Deed[] = ["light", "throw", "draw", "ring", "slow", "again"];
const WHEN: Record<Sense, [string, string]> = {
  stone: ["the stone is home", "the stone leaves home"], near: ["someone is close", "everyone has gone"],
  call: ["a call is heard", "no call has come"], light: ["it lights", "its light goes out"],
  ring: ["its ring returns", "no ring has returned"], beat: ["time beats", "time beats"] };
const DO: Record<Deed, string> = { light: "light", throw: "throw the stone", draw: "draw the stone home", ring: "send a ring", slow: "slow all inside", again: "do the other thing again" };
export const read = (c: Clause): string =>
  `${c.twist === "late" ? "a while after" : c.twist === "third" ? "every third time" : "when"} ${WHEN[c.when][c.twist === "not" ? 1 : 0]}, ${DO[c.does]}`;

const far = (x: number, y: number, a: number, b: number): number => Math.hypot(x - a, y - b);
const roll = <T>(w: World, list: readonly T[]): T => { w.seed = (w.seed * 48271) % 2147483647; return list[w.seed % list.length]!; };
const note = (m: Mind, t: number, text: string): void => { m.log.push({ t, text }); if (m.log.length > 9) m.log.shift(); };
const bodies = (w: World): { x: number; y: number }[] => [...w.minds, ...(w.you && !w.you.w ? [w.you] : [])];

export const site = (w: World, x: number, y: number, law: Clause[]): Site => ({
  x, y, law: law.map((c) => ({ ...c })), stone: [x, y], lit: 0, slow: 0, turn: 0, rings: [], was: [false, false],
  count: [0, 0], due: [0, 0], at: [0, 0], n: [0, 0], did: [], beat: w.t, called: w.t, back: w.t });

/** a first draft from what the mind already holds: its sense is its belief, and the second part feeds on the first */
export function compose(w: World, who: number): Clause[] {
  const d = w.duel, h = d && d.cand[0]!.length ? belief(d, who === 2 ? 1 : 0) : undefined;
  const when: Sense = h === "weight" ? "stone" : h === "near" ? "near" : h === "call" ? "call" : h === "self" ? "beat" : w.called ? "call" : "near";
  const does = roll<Deed>(w, ["light", "throw", "ring"]);
  const then: Sense = does === "light" ? "light" : does === "ring" ? "ring" : "stone";
  return [{ when, twist: when === "beat" ? "" : roll<Twist>(w, ["", "", "not", "third"]), does },
    { when: then, twist: then === "stone" ? "not" : roll<Twist>(w, ["", "late", "not"]), does: roll(w, DEEDS.filter((x) => x !== does)) }];
}
/** one part changes: the part that stayed silent, if there is one */
export function amend(w: World, law: Clause[], count: number[]): Clause[] {
  const out = law.map((c) => ({ ...c })), k = count[0]! <= count[1]! ? 0 : 1, c = out[k]!;
  const o = out[1 - k]!.does, fed: Sense = o === "light" ? "light" : o === "ring" ? "ring" : "stone";
  if (!count[k]) { c.when = roll(w, [fed, fed, ...SENSES].filter((s) => s !== c.when)); if (c.when === "beat") c.twist = ""; }
  c.does = roll(w, DEEDS.filter((x) => x !== c.does && x !== o && x !== "again"));
  return out;
}

function perform(w: World, s: Site, deed: Deed, k: number, out: boolean): void {
  let seen = true;
  const d = w.duel, rock = out && d && far(d.rock[0], d.rock[1], s.x, s.y) < REACH ? d : undefined;
  if (deed === "light") s.lit = w.t + 1;
  else if (deed === "ring") s.rings.push(w.t);
  else if (deed === "slow") s.slow = w.t + 3;
  else if (deed === "again") { const o = s.law[1 - k]!.does; if (o !== "again") perform(w, s, o, 1 - k, out); return; }
  else {
    const throwing = deed === "throw";
    seen = throwing || far(s.stone[0], s.stone[1], s.x, s.y) > 2;
    s.turn += 2.4;
    const to: [number, number] = throwing ? [s.x + 30 * Math.cos(s.turn), s.y + 30 * Math.sin(s.turn)] : [s.x, s.y];
    s.stone = to;
    if (rock) rock.rock = [...to];
    for (const b of bodies(w)) {
      const r = far(b.x, b.y, s.x, s.y);
      if (r > 1 && r < REACH) { const f = (throwing ? 12 : -12) / r; b.x += (b.x - s.x) * f; b.y += (b.y - s.y) * f; }
    }
  }
  if (seen) { s.count[k]!++; s.did.push(deed); }
}

/** the law runs: what one part does, another may sense */
export function run(w: World, s: Site, out: boolean): void {
  if (w.called && !w.called.w && w.called.t0 > s.called && far(w.called.x, w.called.y, s.x, s.y) < 220) s.called = w.called.t0;
  if (w.t - s.beat >= 3) s.beat = w.t;
  if (s.rings.some((t0) => (w.t - t0) * 90 >= REACH)) { s.back = w.t; s.rings = s.rings.filter((t0) => (w.t - t0) * 90 < REACH); }
  s.law.forEach((c, k) => {
    const held = c.twist === "not" ? 4 : 0.2;
    const now = c.when === "stone" ? far(s.stone[0], s.stone[1], s.x, s.y) < 10 : c.when === "near" ? bodies(w).some((b) => far(b.x, b.y, s.x, s.y) < 35)
      : c.when === "light" ? s.lit > w.t : w.t - (c.when === "ring" ? s.back : c.when === "call" ? s.called : s.beat) < held;
    const active = c.twist === "not" ? !now : now, edge = active && (!s.was[k] || w.t - s.at[k]! >= 2.5); // what lasts is felt again
    s.was[k] = active;
    if (edge) { s.at[k] = w.t; if (!s.due[k] && (c.twist !== "third" || s.n[k]!++ % 3 === 0)) s.due[k] = w.t + (c.twist === "late" ? 2.5 : 0.5); }
    if (s.due[k] && w.t >= s.due[k]!) { s.due[k] = 0; perform(w, s, c.does, k, out); }
  });
}
const score = (s: Site): number => s.count[0]! + s.count[1]! + 10 * new Set(s.did).size;
export const enough = (s: Site): boolean => new Set(s.did).size >= 2 && s.did.length >= 4;

export function begin(w: World, who = 0): void {
  const law = compose(w, who), m = w.minds[who]!;
  w.scribe = { who, critic: who === 1 ? 2 : 1, stage: "try", since: w.t, tries: 1, site: site(w, STUDY[0], STUDY[1], law), kept: [], score: 0,
    say: `${m.name} writes a law and tries it: ${law.map(read).join("; ")}.` };
  note(m, w.t, "I wrote a law nobody gave me");
}

function judge(w: World, q: Scribe): void {
  const m = w.minds[q.who]!, c = w.minds[q.critic]!, s = q.site;
  if (q.stage === "try") {
    if (enough(s)) {
      q.kept = s.law; q.score = score(s); q.stage = "amend";
      const holds = s.law.findIndex((x) => x.does === "slow");
      const other = holds < 0 ? amend(w, s.law, s.count) : s.law.map((x, k) => k === holds ? { ...x, does: "ring" as Deed } : { ...x });
      q.site = site(w, s.x, s.y, other);
      q.say = `${c.name}: ${holds < 0 ? "not like that" : "that would hold me"}. It changes one part: ${other.map(read).join("; ")}.`;
    } else if (q.tries >= 5) { q.stage = "gone"; q.say = `${m.name} saw too little and lets the law go. Press U for another.`; }
    else {
      q.tries++; const next = amend(w, s.law, s.count); q.site = site(w, s.x, s.y, next);
      q.say = `${m.name} saw too little, changes a part: ${next.map(read).join("; ")}.`;
    }
  } else {
    const better = enough(s) && score(s) > q.score;
    if (better) q.kept = s.law;
    q.site = site(w, s.x, s.y, q.kept); q.stage = "carry";
    q.say = `${m.name} keeps ${better ? `${c.name}'s change` : "its own law"} and carries it out to the lamp. C takes it.`;
    for (const x of [m, c]) note(x, w.t, `The law we kept: ${read(q.kept[0]!)}`);
  }
  q.since = w.t;
}

/** runs the written law and moves whoever is busy with it; undefined leaves a mind to its other business */
export function scribe(w: World, m: Mind, i: number, dt: number): number | undefined {
  const q = w.scribe;
  if (!q) return undefined;
  if (i === 0) {
    if (q.stage === "try" || q.stage === "amend" || q.stage === "out") run(w, q.site, q.stage === "out");
    if (q.stage === "held" && w.you) { q.site.x = w.you.x; q.site.y = w.you.y; q.site.stone = [w.you.x, w.you.y]; }
    if ((q.stage === "try" || q.stage === "amend") && w.t - q.since > TRIAL) judge(w, q);
  }
  const trial = q.stage === "try" || q.stage === "amend";
  if (!(i === q.who && (trial || q.stage === "carry")) && !(i === q.critic && q.stage === "amend")) return undefined;
  const to: [number, number] = q.stage === "carry" ? [LAMP[0], LAMP[1] - 35] : [q.site.x + (i === q.who ? 30 : -45), q.site.y];
  const gap = far(m.x, m.y, to[0], to[1]);
  m.heading = Math.atan2(to[1] - m.y, to[0] - m.x);
  if (q.stage === "carry") {
    q.site.x = m.x; q.site.y = m.y; q.site.stone = [m.x, m.y];
    if (gap <= 8) { q.site = site(w, to[0], to[1], q.kept); q.stage = "out"; q.say = `The written law now runs by the lamp. C picks it up.`; return 0; }
  } else if (gap <= 8) { q.since = Math.min(q.since, w.t); return 0; }
  else q.since = Math.min(w.t, q.since + dt); // the trial waits for its author
  return Math.min(gap, 70 * dt);
}

/** your hand: take the law up, or set it down where you stand */
export function take(w: World): string {
  const q = w.scribe, you = w.you;
  if (!q || !you || you.w) return "There is no written law to take.";
  if (q.stage === "held") { q.site = site(w, you.x, you.y, q.kept); q.site.lit = w.t + 1; q.stage = "out"; return (q.say = "You set the law down. It runs here now."); }
  if ((q.stage !== "carry" && q.stage !== "out") || far(you.x, you.y, q.site.x, q.site.y) > 70) return "Stand by a kept law to take it.";
  q.stage = "held";
  return (q.say = "You carry the law. Press C to set it down.");
}
/** how fast anything moves at a place */
export const mire = (w: World, x: number, y: number): number => {
  const q = w.scribe;
  return q && q.stage !== "held" && q.stage !== "carry" && q.site.slow > w.t && far(x, y, q.site.x, q.site.y) < REACH ? 0.3 : 1;
};
