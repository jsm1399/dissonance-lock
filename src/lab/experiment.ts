/** A bloom lights for a reason nobody tells. A mind lives one moment twice, changes one thing, and states a cause. */
import type { World, Mind } from "./habitat.js";
export type Law = "near" | "call" | "self";
export interface Exp { stage: "look" | "ask" | "again" | "test" | "done"; asked: number; from: number; c1: boolean; lit: boolean; me?: boolean; end: number; right?: boolean }
export interface Bloom { x: number; y: number; law: Law; litAt: number; near: number; was: number; say: string; e: Exp }
declare module "./habitat.js" { interface World { bloom?: Bloom } }
const fresh = (): Exp => ({ stage: "look", asked: 0, from: 0, c1: false, lit: false, end: 0 });

export function sprout(w: World, law: Law = (["near", "call", "self"] as const)[Math.floor(Math.random() * 3)]!): void {
  w.bloom ??= { x: 450, y: 390, law, litAt: -99, near: 0, was: -99, say: "", e: fresh() };
}

/** runs the bloom and the first mind's inquiry; returns that mind's pace while it is at it */
export function tend(w: World, m: Mind, i: number, dt: number): number | undefined {
  const b = w.bloom;
  if (!b || i !== 0) return undefined;
  const e = b.e, d = Math.hypot(b.x - m.x, b.y - m.y);
  const called = (since: number) => !!m.lived?.some((q) => q.k === "call" && q.t > since);
  const tell = (s: string) => { b.say = s; m.log.push({ t: w.t, text: s }); if (m.log.length > 9) m.log.shift(); };
  b.near = d < 60 ? b.near + dt : 0;
  const newest = Math.max(-99, ...(m.lived ?? []).filter((q) => q.k === "call").map((q) => q.t));
  const due = b.law === "near" ? b.near > 1.5 : b.law === "self" ? w.t % 9 < dt : newest > b.was;
  const lit = due && w.t - b.litAt > 6;
  if (lit) { b.litAt = w.t; b.was = newest; }
  const go = (r: number) => {
    m.heading = Math.atan2(b.y - m.y, b.x - m.x) + (d < r ? Math.PI : 0);
    return Math.abs(d - r) > 8 ? 55 * dt : 0;
  };
  if (e.stage === "look") {
    if (lit && d < 60) Object.assign(e, { stage: "ask", asked: w.t, c1: called(w.t - 12) }), tell("It lit. Because of me? Turn time back (Z)");
    return go(40);
  }
  if (e.stage === "ask") {
    if (w.t - e.asked > 12) b.e = fresh(), b.say = "";
    return 0;
  }
  if (e.stage === "again") {
    e.lit ||= lit;
    if (w.t < e.asked + 5) return go(170);
    if (called(e.from) !== e.c1) { tell("You changed something too. I cannot tell"); b.e = fresh(); }
    else {
      e.me = !e.lit; e.stage = "test"; e.end = w.t + 20;
      tell(e.me ? "It lights because I come near" : e.c1 ? "Not me. You, or nothing at all" : "Not me. It lights regardless");
    }
    delete w.haven;
    return 0;
  }
  if (e.stage === "test") {
    const away = d > 100;
    if (lit && away) e.right = !e.me;
    else if (lit && e.me && w.t > e.end - 10) e.right = true;
    if (e.right !== undefined || w.t > e.end + 10) {
      e.stage = "done"; e.end = w.t;
      tell(e.right === undefined ? "Nothing has tested my word yet" : e.right ? "It happened as my cause says" : "I was wrong about the cause");
    }
    return go(e.me && w.t > e.end - 10 ? 40 : 170);
  }
  if (w.t - e.end > 25) b.e = fresh(), b.say = "";
  return undefined;
}

/** granting the request: the shelter is closed round the asker, at your cost */
export function grant(w: World): void {
  const b = w.bloom, m = w.minds[0]!;
  if (b?.e.stage !== "ask" || w.haven || (w.energy ?? 100) < 20) return;
  w.energy = (w.energy ?? 100) - 20;
  w.haven = { x: m.x, y: m.y, r: 60, who: 0 };
}

/** the inquiry goes back with the mind that holds it */
export function recur(back: World, now: World): void {
  const b = now.bloom;
  if (b?.e.stage !== "ask") return;
  back.bloom = { ...b, litAt: -99, near: 0, was: back.t, say: "This time I stay away", e: { ...b.e, stage: "again", from: back.t, lit: false } };
}
