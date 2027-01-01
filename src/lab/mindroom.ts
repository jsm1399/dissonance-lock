/** A mind that cannot settle a question opens a room along the fourth direction, changes one law there, and tests it. */
import type { World, Mind } from "./habitat.js";
import type { Cause, Duel } from "./rivals.js";

export const ROOM: [number, number] = [530, 340];
export const RADIUS = 60, DEEP = 1, WAIT = 12, TEST = 16;
export interface Room {
  who: number; mute: Cause | "all"; law: Duel["law"]; has: Cause[];
  stone: [number, number]; lit: boolean; glow: boolean; from: number; done: number; say: string;
}
declare module "./habitat.js" { interface World { room?: Room } }
const LAW = { weight: "a stone weighs nothing", near: "coming close counts for nothing", call: "no call can be heard", all: "nothing we do can reach the lamp" };
const WHAT = { weight: "the stone", near: "a mind coming close", call: "a call" };
const gap = (x: number, y: number, p: [number, number]) => Math.hypot(x - p[0], y - p[1]);
export const inRoom = (w: World): boolean => !!w.room && !!w.you && w.you.w > 0 && gap(w.you.x, w.you.y, ROOM) < RADIUS;
export const roomLaw = (r: Room): string => LAW[r.mute];

/** unprompted: a rival left holding two causes, or none, makes a place to find out */
function open(w: World, d: Duel): void {
  if (w.room || (d.stage !== "ask" && d.stage !== "done") || w.t - d.since < WAIT) return;
  const r = [0, 1].find((k) => d.cand[k]!.length !== 1);
  if (r === undefined) return;
  const has = d.cand[r]!, mute = (has[0] ?? "all") as Room["mute"], name = w.minds[r + 1]!.name;
  w.room = { who: r + 1, mute, law: d.law, has: mute === "all" ? ["weight", "near", "call"] : [...has],
    stone: [ROOM[0], ROOM[1]], lit: false, glow: false, from: -1, done: -1, say: "" };
  if (!w.room.has.includes("weight")) w.room.stone = [ROOM[0] + 50, ROOM[1]];
  w.room.say = d.say = `${name} cannot settle it here. It opens a room where ${LAW[mute]}. Walk in and press T.`;
}

function conclude(w: World, d: Duel, room: Room): void {
  const r = room.who - 1, m = w.minds[room.who]!, other = w.minds[3 - room.who]!, h = room.mute;
  let found: string;
  if (h === "all") {
    d.cand[r] = room.glow ? [] : ["weight", "near", "call"];
    found = room.glow ? "it lights by itself" : "it does not light by itself";
  } else {
    d.cand[r] = room.glow ? d.cand[r]!.filter((c) => c !== h) : [h];
    found = `${WHAT[h]} ${room.glow ? "is not needed" : "is what lights it"}`;
  }
  room.done = w.t; delete m.w;
  room.say = d.say = `${m.name}: ${found}. ${other.name}: that is true in your room, where ${LAW[h]}. Not proved out here.`;
  for (const [q, text] of [[m, `In my room I learned ${found}`], [other, `${m.name}'s room has another law. I do not accept it`]] as const) {
    q.log.push({ t: w.t, text }); if (q.log.length > 9) q.log.shift();
  }
}

/** opens the room, and walks and tests the mind that made it; undefined leaves the mind to its other business */
export function inquire(w: World, d: Duel, m: Mind, i: number, dt: number): number | undefined {
  if (i === 1) open(w, d);
  const room = w.room;
  if (!room || room.done >= 0 || room.who !== i) return undefined;
  const post: [number, number] = [ROOM[0] + 25, ROOM[1]];
  m.heading = Math.atan2(post[1] - m.y, post[0] - m.x);
  if (room.from < 0) {
    if (gap(m.x, m.y, post) > 8) return 55 * dt;
    room.from = w.t; m.w = DEEP;
  }
  const you = inRoom(w) ? w.you! : undefined, on = (c: Cause) => room.mute !== "all" && room.mute !== c;
  if (you && gap(you.x, you.y, room.stone) < 16) { // you can push its stone
    const a = Math.atan2(room.stone[1] - you.y, room.stone[0] - you.x);
    room.stone = [you.x + Math.cos(a) * 16, you.y + Math.sin(a) * 16];
  }
  const called = !!you && !!w.called && w.called.w > 0 && w.t - w.called.t0 < 4 && w.called.t0 >= room.from;
  const near = gap(m.x, m.y, ROOM) < 45 && room.has.includes("near") || !!you && gap(you.x, you.y, ROOM) < 45;
  room.lit = room.law === "self" ? (w.t - room.from) % 13 > 10.5
    : room.law === "weight" ? on("weight") && gap(room.stone[0], room.stone[1], ROOM) < 45
    : room.law === "near" ? on("near") && near
    : on("call") && (called || room.has.includes("call"));
  room.glow ||= room.lit;
  if (w.t - room.from > TEST) conclude(w, d, room);
  return 0;
}
