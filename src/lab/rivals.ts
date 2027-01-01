/** Two minds hold different causes for one light. Each composes its own test; you give one of them the time to run it. */
import type { World, Mind } from "./habitat.js";
import { inquire } from "./mindroom.js";
export type Cause = "weight" | "near" | "call";
type Facts = Record<Cause, boolean>;
export interface Duel {
  law: Cause | "self"; rock: [number, number]; lit: boolean;
  stage: "watch" | "ask" | "test" | "done"; since: number; who: number;
  /** per rival (minds 1 and 2): causes its own senses have not ruled out, and what it sensed in this test */
  cand: Cause[][]; saw: Facts[]; glow: boolean; from: number; say: string;
}
declare module "./habitat.js" { interface World { duel?: Duel } }
export const LAMP: [number, number] = [385, 420];
export const COST = 50;
const ORDER: Cause[][] = [["near", "call", "weight"], ["weight", "call", "near"]];
const WORDS: Record<Cause, string> = { weight: "the stone", near: "a mind coming close", call: "your call" };
const none = (): Facts => ({ weight: false, near: false, call: false });
const dist = (a: { x: number; y: number }, p: [number, number]) => Math.hypot(a.x - p[0], a.y - p[1]);

export function kindle(w: World, law: Duel["law"] = (["weight", "near", "call", "self"] as const)[Math.floor(Math.random() * 4)]!): void {
  w.duel ??= { law, rock: [LAMP[0], LAMP[1] - 35], lit: false, stage: "watch", since: w.t, who: -1,
    cand: [[], []], saw: [none(), none()], glow: false, from: -1, say: "" };
}
/** what rival r believes */
export const belief = (d: Duel, r: number): Cause | "self" => ORDER[r]!.find((c) => d.cand[r]!.includes(c)) ?? "self";
export const words = (c: Cause | "self"): string => c === "self" ? "nothing we do" : WORDS[c];
/** the experiment a rival composes: its own cause present, every other one held away */
export function plan(d: Duel, r: number): Facts { const h = belief(d, r); return { weight: h === "weight", near: h === "near", call: h === "call" }; }
export const describe = (p: Facts): string =>
  `${p.weight ? "I carry the stone in" : "I take the stone away"}, ${p.near ? "I stand close" : "I stand back"}, ${p.call ? "you call" : "you stay silent"}`;

const heard = (w: World, at: { x: number; y: number }, since: number): boolean =>
  !!w.called && !w.called.w && w.called.t0 > since && Math.hypot(at.x - w.called.x, at.y - w.called.y) < 220;
const facts = (w: World, d: Duel, m: Mind, since: number): Facts =>
  ({ weight: dist({ x: d.rock[0], y: d.rock[1] }, LAMP) < 45, near: w.minds.slice(1, 3).some((q) => dist(q, LAMP) < 45), call: heard(w, m, since) });

function judgeAll(w: World, d: Duel, first: boolean): void {
  const before = [belief(d, 0), belief(d, 1)];
  for (const r of [0, 1]) {
    const f = d.saw[r]!, pool: Cause[] = first ? ["weight", "near", "call"] : d.cand[r]!;
    d.cand[r] = pool.filter((c) => d.glow ? f[c] : !f[c]);
  }
  const [a, b] = [belief(d, 0), belief(d, 1)], name = (r: number) => w.minds[r + 1]!.name;
  const wrong = first ? [] : [0, 1].filter((r) => before[r] !== belief(d, r)).map(name);
  d.stage = a === b ? "done" : "ask"; d.since = w.t; d.who = -1;
  const head = first ? "It lit." : `${d.glow ? "It lit" : "It stayed dark"}. ${wrong.length ? wrong.join(" and ") + " proved wrong." : "Neither is proved wrong."}`;
  d.say = a === b ? `${head} Both now hold: ${words(a)}.`
    : `${head} ${name(0)}: ${words(a)}. ${name(1)}: ${words(b)}. Stand by one and press Z (${COST} energy).`;
  for (const r of [0, 1]) { const m = w.minds[r + 1]!; m.log.push({ t: w.t, text: `I hold it is ${words(belief(d, r))}` }); if (m.log.length > 9) m.log.shift(); }
}

/** runs the lamp and moves the two rivals; returns a rival's pace */
export function debate(w: World, m: Mind, i: number, dt: number): number | undefined {
  const d = w.duel;
  if (!d || i < 1 || i > 2) return undefined;
  const r = i - 1;
  if (i === 1) {
    const near = w.minds.slice(1, 3).some((q) => dist(q, LAMP) < 45), on = dist({ x: d.rock[0], y: d.rock[1] }, LAMP) < 45;
    d.lit = d.law === "weight" ? on : d.law === "near" ? near : d.law === "self" ? w.t % 13 < 2.5
      : heard(w, { x: LAMP[0], y: LAMP[1] }, Math.max(d.since, w.t - 4));
    if (d.stage === "done" && w.t - d.since > 40) { delete w.duel; delete w.room; kindle(w); return undefined; }
  }
  const inside = inquire(w, d, m, i, dt);
  if (inside !== undefined) return inside;
  const go = (p: [number, number], stop: number): number => {
    m.heading = Math.atan2(p[1] - m.y, p[0] - m.x);
    return dist(m, p) > stop ? 55 * dt : 0;
  };
  const post: [number, number] = r === 0 ? [LAMP[0] + 30, LAMP[1]] : [LAMP[0] - 10, LAMP[1] - 75];
  const back: [number, number] = [LAMP[0] + (r ? -120 : 120), LAMP[1]];
  if (d.stage === "watch") {
    if (i === 2 && d.lit && dist(w.minds[1]!, LAMP) < 45 && dist(m, post) < 20) {
      d.glow = true; d.saw = [1, 2].map((k) => facts(w, d, w.minds[k]!, d.since)); judgeAll(w, d, true);
    }
    return go(post, 8);
  }
  if (d.stage !== "test") return go(d.stage === "ask" ? (r ? [LAMP[0] + 20, LAMP[1] + 50] : [LAMP[0] + 85, LAMP[1] + 30]) : back, 10);
  if (r !== d.who) return go(back, 10);
  const p = plan(d, d.who), spot: [number, number] = p.weight ? [LAMP[0], LAMP[1] - 35] : [LAMP[0] - 90, LAMP[1] - 50];
  const rock = { x: d.rock[0], y: d.rock[1] };
  if (d.from < 0 && dist(rock, spot) > 6) {
    if (dist(m, d.rock) > 14) return go(d.rock, 6);
    const pace = go(spot, 2); d.rock = [m.x, m.y];
    return pace;
  }
  const stand: [number, number] = p.near ? [LAMP[0] + 25, LAMP[1]] : back;
  if (d.from < 0) {
    if (dist(m, stand) <= 10) {
      d.from = w.t; d.glow = false; d.saw = [none(), none()];
      d.say = p.call ? "The test is running. Call now (Space)." : "The test is running. Stay silent, or spoil it.";
    }
    return go(stand, 8);
  }
  d.glow ||= d.lit;
  for (const k of [0, 1]) { const f = facts(w, d, w.minds[k + 1]!, d.from), s = d.saw[k]!; s.weight ||= f.weight; s.near ||= f.near; s.call ||= f.call; }
  if (w.t - d.from > 8) judgeAll(w, d, false);
  return go(stand, 8);
}

/** which asking rival you are standing by, if you can pay for its time */
export function chosen(w: World): number {
  const d = w.duel, you = w.you;
  if (!d || d.stage !== "ask" || !you || (w.energy ?? 100) < COST) return -1;
  const ds = [1, 2].map((k) => Math.hypot(w.minds[k]!.x - you.x, w.minds[k]!.y - you.y));
  const r = ds[0]! <= ds[1]! ? 0 : 1;
  return ds[r]! < 120 && !(w.room && w.room.done < 0 && w.room.who === r + 1) ? r : -1;
}
/** the turned-back world carries the argument, and the chosen test starts clean of your undone calls */
export function reargue(back: World, now: World): void {
  const r = chosen(now), d = now.duel;
  if (r < 0 || !d) return;
  back.duel = { ...structuredClone(d), rock: [...(back.duel?.rock ?? d.rock)], stage: "test", who: r, since: back.t, from: -1,
    say: `${now.minds[r + 1]!.name}: ${describe(plan(d, r))}.` };
  back.energy = (now.energy ?? 100) - COST;
  delete back.called;
  back.pulses = back.pulses.filter((p) => !(p.ghost && p.yours));
}
