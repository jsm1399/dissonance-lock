/** The Inhabitants: a small world whose minds learn one law (how fast signals travel) only from what reaches them.
 *  Beacon signals carry their place and instant, so they can be timed. Talk carries only words: who, what, and how old. */
export const W = 900, H = 640;
/** a spoken claim; `who` is a mind's index or YOU; `asOf` is when the number was last measured */
export interface Talk { who: number; v: number; asOf: number }
export interface News { v: number; asOf: number; judged: boolean }
export interface Pulse { x: number; y: number; t0: number; r: number; yours: boolean; heard: number[]; talk?: Talk; n?: number; ghost?: boolean; from?: number;
  /** a mind's own test: who called, off which post; `sent` marks the echo coming back, `done` that it has landed */
  call?: number; post?: number; sent?: number; done?: boolean
  /** how far along the unseen fourth direction it set out from */
  w?: number;
  /** a call aimed at a place; `thru` has crossed between realities, `leak` arrived from the other one (read by the view, never by a mind) */
  aim?: [number, number]; thru?: boolean; leak?: boolean; plea?: number }
export interface Memory { t: number; text: string }
import { raiseEar, take, type Fix, type Ping, attend, honour, lapse, type Meet } from "./instrument.js";
export interface World { mark?: Fix; meet?: Meet; called?: { x: number; y: number; w: number; t0: number } }
export interface Mind { pings?: Ping[]; mast?: [number, number]; early?: Ping[]; stood?: boolean }
export interface Pulse { ping?: Ping; ahead?: boolean }
export interface Post { ear?: boolean }
/** a bare call of yours, the one thing the instrument times */
const isCall = (p: Pulse): boolean => p.yours && !p.talk && !p.act && !p.leak && !p.ghost && !p.aim && p.from === undefined && p.call === undefined && p.plea === undefined && !p.ping;
const report = (x: number, y: number, t0: number, heard: number[], ping: Ping): Pulse => ({ x, y, t0, r: 0, yours: false, heard, ping });
import { gossip, notice, stalk, type Know } from "./knower.js";
import { chase, heardIt, heardYou, utter, type Caller } from "./caller.js";
export interface World { caller?: Caller }
export interface Pulse { src?: boolean }
import { drag, sample, survey } from "./patch.js";
import { scribe, mire } from "./written.js";
import { debate, reargue } from "./rivals.js";
import { recur, tend } from "./experiment.js";
import { act as foresee, drain, hold, judge as verify, perceive, told } from "./witness.js";
const muse = (w: World) => (m: Mind, text: string): void => remember(w, m, text);
export interface Mind {
  name: string; hue: string; blur: number; x: number; y: number; heading: number;
  seen: number[]; doubt: number[]; belief: number | null; count: number; shock: number; log: Memory[];
  /** seconds the last arrival missed its prediction (negative: early), and that miss in units of this mind's own sensing error */
  miss?: number; surprise?: number;
  /** how far it trusts each speaker (0 to 1), and the last thing each one told it */
  trust?: number[]; news?: (News | null)[];
  /** when it last timed a signal; how old the evidence for its belief is; when it last changed its mind by measuring */
  felt?: number; dated?: number; changed?: number;
  /** whose word the belief rests on (null or absent: its own measurement) */
  teller?: number | null;
  /** beacon signals it has felt, and when it last caught cause and effect out of order */
  stamps?: number[]; torn?: number;
  /** the call it is listening for, when its last test ended, and how many it has finished */
  probe?: { t: number; x: number; y: number; post: number; why: string }; tested?: number; tests?: number;
  /** where it last learned each post stands; a signal carries its place, so only light brings news */
  map?: ([number, number] | null)[];
  /** how far out of sight it has inferred each post to lie, and an echo it cannot yet explain */
  deep?: number[]; odd?: { post: number; v: number; d: number; took: number };
  /** when each post was last heard, the silence it is looking into, and how often it has concluded something was in the way */
  last?: (number | null)[]; hush?: { k: number; t: number; x: number; y: number }; walled?: number;
  /** where each post last spoke from, a two-places puzzle under test, and places that speak but hold nothing */
  spots?: ({ at: [number, number]; was?: [number, number]; flips: number; t: number } | null)[];
  two?: { k: number; t: number; at: [number, number][]; got: boolean[] }; beyond?: [number, number][];
  said?: number; saidAt?: number; noted?: string; ear?: { t: number; who: number; v: number; age: number };
}
/** signs: events none of them could have caused (k: the post, -1 for a wall, -2 for a voice). asked: waiting for an answer. */
export interface Mind { signs?: { t: number; k: number }[]; asked?: number; knows?: boolean; told?: boolean }
export const WAIT = 40;
export interface Mind { know?: Know }
export interface Pulse { act?: boolean }
/** what an early signal told a mind: post k will speak from `at` in the signal of time n. forks: it has learned that a heard future need not happen */
export interface Foretold { k: number; n: number; at: [number, number]; go: boolean; moved: boolean; got?: boolean; end?: number }
export interface Mind { ahead?: Foretold; forks?: boolean }
export interface World { stamp?: number; t: number; speed: number; next: number; seed: number; pulses: Pulse[]; minds: Mind[]; dark?: boolean; curious?: boolean; posts?: Post[]; stone?: number; side?: number; other?: World; walls?: Wall[]; energy?: number }
/** solid matter on the ground: no signal passes through it while it stands */
export interface Wall { x1: number; y1: number; x2: number; y2: number; up: number; down?: number }
export const FULL = 100, WALL = 40, STONE_COST = 20, SPAN = 180, SILENT = 12, SEARCH = 30;
export const energyOf = (w: World): number => w.energy ?? FULL;
export const standing = (w: World): Wall[] => (w.walls ?? []).filter((q) => q.down === undefined);
/** how far along the way from a to b the wall is crossed (0 to 1), or null */
export function crossing(q: Wall, ax: number, ay: number, bx: number, by: number): number | null {
  const dx = bx - ax, dy = by - ay, ex = q.x2 - q.x1, ey = q.y2 - q.y1, n = dx * ey - dy * ex;
  if (!n) return null;
  const u = ((q.x1 - ax) * ey - (q.y1 - ay) * ex) / n, v = ((q.x1 - ax) * dy - (q.y1 - ay) * dx) / n;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? u : null;
}
/** did a wall stand in the way when the front got there? A signal from off the ground (fourth direction) passes by. */
export function blocked(w: World, p: { x: number; y: number; t0: number; w?: number }, x: number, y: number): boolean {
  if (p.w) return false;
  return !!w.walls?.some((q) => {
    const u = crossing(q, p.x, p.y, x, y);
    if (u === null) return false;
    const t = p.t0 + u * Math.hypot(x - p.x, y - p.y) / w.speed;
    return t >= q.up && t < (q.down ?? Infinity);
  });
}
/** raise a wall across your path, or take down the one you stand by; says what happened */
export function build(w: World, x: number, y: number, heading: number): string {
  const near = standing(w).find((q) => Math.hypot((q.x1 + q.x2) / 2 - x, (q.y1 + q.y2) / 2 - y) < 135);
  if (near) {
    near.down = w.t;
    w.energy = Math.min(FULL, energyOf(w) + WALL / 2);
    return "wall taken down";
  }
  if (energyOf(w) < WALL) return `not enough energy (${energyOf(w).toFixed(0)} of ${WALL})`;
  const cx = x + Math.cos(heading) * 105, cy = y + Math.sin(heading) * 105;
  const sx = -Math.sin(heading) * SPAN / 2, sy = Math.cos(heading) * SPAN / 2;
  (w.walls ??= []).push({ x1: cx - sx, y1: cy - sy, x2: cx + sx, y2: cy + sy, up: w.t });
  w.energy = energyOf(w) - WALL;
  return "wall raised";
}

/** matter: a post stands where it was last put; `by` marks a stone a mind raised, which sends no beacon */
export interface Post { x: number; y: number; by?: number; gone?: boolean; w?: number; came?: number; left?: number; tick?: number }
/** seek: matter it is walking up to. missing: its open call is to a place a post went silent */
export interface Mind { seek?: [number, number]; missing?: boolean }
/** how far a signal must travel from where it set out to a point on the ground */
export const reach = (p: { x: number; y: number; w?: number }, x: number, y: number): number => Math.hypot(x - p.x, y - p.y, p.w ?? 0);
export const DEPTH = 180;
export const STONE = 3, FAR = 230;
export const stoneLeft = (w: World): number => w.stone ?? STONE;
export const postsOf = (w: World): Post[] => (w.posts ??= BEACONS.map(([x, y]) => ({ x, y })));
export const mapOf = (m: Mind): ([number, number] | null)[] => (m.map ??= BEACONS.map(([x, y]): [number, number] => [x, y]));
export const YOU = 3;
/** seconds with nothing to time before a mind will take another's word, and the trust a speaker needs */
export const QUIET = 6, TRUSTED = 0.5;
export const speaker = (w: World, who: number): string => who === YOU ? "you" : w.minds[who]!.name;
export const trustIn = (m: Mind, who: number): number => m.trust?.[who] ?? 0.5;
export const agree = (a: number, b: number): boolean => Math.abs(a - b) < b * 0.12;
export const inDark = (w: World, m: Mind): boolean => w.t - (m.felt ?? -99) > QUIET;
export const BEACONS: [number, number][] = [[110, 110], [790, 180], [380, 560]];
export const SPEEDS = [53, 80, 120, 180, 270];

export function createWorld(seed = 1): World {
  const mind = (name: string, hue: string, blur: number, x: number, y: number, heading: number): Mind =>
    ({ name, hue, blur, x, y, heading, seen: [], doubt: [], belief: null, count: 0, shock: -99, log: [] });
  return { t: 0, speed: 120, next: 0, seed, pulses: [], minds: [
    mind("Ivo", "#8fe3ff", 0.01, 300, 250, 0.4), mind("Sel", "#ffc46b", 0.03, 620, 400, 2.6),
    mind("Orun", "#d7a6ff", 0.06, 520, 130, 4.4),
  ] };
}

function random(w: World): number { w.seed = (w.seed * 48271) % 2147483647; return w.seed / 2147483647; }
const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
/** how far an arrival after `took` seconds over `d` misses the prediction of speed `to`, in sensing errors */
const off = (took: number, d: number, to: number, m: Mind): number =>
  Math.abs(took - d / to) / ((d / to) * Math.max(0.04 / 3.5, m.blur));
const fits = (took: number, d: number, to: number, m: Mind): boolean => off(took, d, to, m) <= 3.5;

/** when the mind expects the next beacon signal it has not yet felt (null: no belief or nothing on the way) */
export function expected(w: World, m: Mind): number | null {
  if (m.belief === null) return null;
  const i = w.minds.indexOf(m);
  const due = w.pulses.filter((p) => !p.yours && !p.talk && p.vision === undefined && p.call === undefined && p.plea === undefined && !p.ghost && !p.heard.includes(i))
    .map((p) => p.t0 + Math.hypot(m.x - p.x, m.y - p.y) / m.belief!);
  return due.length ? Math.min(...due) : null;
}

function remember(w: World, m: Mind, text: string): void {
  m.log.push({ t: w.t, text });
  if (m.log.length > 9) m.log.shift();
}

/** one observation: a single odd one is doubted; two that agree, or one backed by fresher trusted news, overturn the belief */
export function observe(w: World, m: Mind, v: number, d = 120): void {
  const took = d / v, say = (n: number): string => n.toFixed(0);
  const before = [0, 1, 2, YOU].map((who) => trustIn(m, who));
  m.count++;
  // whatever it was told is now checked, once, against what it has just measured
  m.news?.forEach((n, who) => {
    // news older than its own last change of mind is out of date, not a falsehood
    if (!n || n.judged || n.asOf < (m.changed ?? -1)) return;
    n.judged = true;
    m.trust ??= [0.5, 0.5, 0.5, 0.5];
    // ordinary sensing noise is not a lie: close enough to tell one law from another counts
    m.trust[who] = 0.6 * trustIn(m, who) + (agree(n.v, v) || fits(took, d, n.v, m) ? 0.4 : 0);
  });
  let held = true;
  if (m.belief !== null) { m.miss = took - d / m.belief; m.surprise = off(took, d, m.belief, m); }
  if (m.belief === null) {
    m.seen = [v];
    remember(w, m, `first guess: signals travel ${say(v)}`);
  } else if (fits(took, d, m.belief, m)) {
    if (m.teller != null) remember(w, m, `measured it: ${speaker(w, m.teller)} told me right`);
    else if (m.doubt.length) remember(w, m, `${say(m.doubt[0]!)} was a fluke; ${say(m.belief)} holds`);
    m.doubt = [];
    m.seen = [...m.seen.slice(-11), v];
  } else if (m.teller != null) {
    m.shock = m.changed = w.t;
    remember(w, m, `${speaker(w, m.teller)} told me ${say(m.belief)}; I get ${say(v)}`);
    m.seen = [v];
    m.doubt = [];
  } else if (m.doubt.length && fits(took, d, m.doubt[0]!, m)) {
    const now = mean([m.doubt[0]!, v]);
    remember(w, m, `I was wrong. ${say(m.belief)} is now ${say(now)}`);
    m.seen = [m.doubt[0]!, v];
    m.doubt = [];
    m.changed = w.t;
  } else {
    m.shock = w.t;
    const backer = (m.news ?? []).findIndex((n, who) =>
      n !== null && before[who]! >= TRUSTED && n.asOf > (m.dated ?? -99) && fits(took, d, n.v, m));
    if (backer >= 0) {
      remember(w, m, `${backer === YOU ? "you were" : `${speaker(w, backer)} was`} right: ${say(m.belief)} is now ${say(v)}`);
      m.seen = [v];
      m.doubt = [];
      m.changed = w.t;
    } else {
      remember(w, m, `came ${Math.abs(m.miss!).toFixed(1)}s ${m.miss! < 0 ? "early" : "late"}: ${say(v)}, not ${say(m.belief)}`);
      m.doubt = [v];
      held = false;
    }
  }
  m.belief = mean(m.seen);
  m.felt = w.t;
  if (held) { m.dated = w.t; m.teller = null; }
}

export interface Warn { who: number; k: number; at: [number, number]; x: number; y: number; t: number }
export interface Pulse { warn?: Warn }
export interface Mind { turns?: boolean; cry?: Warn; warned?: Warn & { go: boolean }; selfTrust?: number }
const faith = (m: Mind): number => m.selfTrust ?? (m.forks ? 0.4 : 0.6);
/** a mind that knows time can run back calls a change into the world, in case its earlier self gets to hear it */
function cry(w: World, m: Mind, i: number, k: number, at: [number, number]): void {
  if (!m.turns || m.warned) return;
  m.cry = { who: i, k, at, x: m.x, y: m.y, t: w.t };
  w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], warn: m.cry });
  remember(w, m, "it moved. I call this back to who I was");
}
function heed(w: World, m: Mind, n: Warn): void {
  if (n.t <= w.t) return;
  const go = faith(m) > 0.5;
  m.warned = { ...n, go }; m.turns = true;
  remember(w, m, `my voice, ${(n.t - w.t).toFixed(0)}s ahead: a post moves. ${go ? "I go" : "I doubt it"}`);
}
function settle(w: World, m: Mind, came: boolean): void {
  m.selfTrust = Math.max(0, Math.min(1, faith(m) + (came ? 0.25 : -0.3)));
  delete m.warned;
  remember(w, m, came ? "it moved, as I warned myself" : "it did not move. That future is not mine");
}
/** seconds of the past that one rewind unwrites */
export const JUMP = 12;
export function keep(past: World[], w: World): void {
  if (past.length && w.t - past[past.length - 1]!.t < 1) return;
  const { other: _, ...now } = w;
  past.push(structuredClone(now));
  if (past.length > JUMP + 2) past.shift();
}
/** put the world back as it was; the abandoned future runs on as a second reality, and signals sent since then also fly on into the past */
export function rewind(w: World, past: World[]): World | null {
  const from = [...past].reverse().find((s) => w.t - s.t >= JUMP) ?? past[0];
  if (!from || w.t - from.t < 3) return null;
  const back = structuredClone(from);
  // a sheltered mind soaks up what would have flown back: only it carries the future
  const sheltered = hold(back, w, muse);
  if (sheltered) recur(back, w);
  for (const p of sheltered ? [] : w.pulses) {
    if (p.t0 <= back.t || p.src || p.warn || p.ping || p.vision !== undefined || (p.yours && !p.ghost && p.t0 === w.called?.t0 && !p.talk && !p.act)) continue;
    const heard = back.minds.flatMap((m, i) => Math.hypot(m.x - p.x, m.y - p.y) <= p.r || p.heard.includes(i) && p.talk?.who === i ? [i] : []);
    back.pulses.push({ ...p, heard, ghost: true });
  }
  for (const { cry: c } of sheltered ? [] : w.minds) if (c && c.t > back.t) back.pulses.push({ x: c.x, y: c.y, t0: back.t, r: 0, yours: false, heard: [], ghost: true, warn: c });
  delete back.mark; delete back.meet;
  // your last undone call arrives whole, from where you will make it, still stamped with the time you will
  const c = w.called;
  if (!sheltered && c && c.t0 > back.t) back.pulses.push({ x: c.x, y: c.y, w: c.w, t0: c.t0, r: 0, yours: true, heard: [], ghost: true, ahead: true });
  reargue(back, w);
  past.length = 0;
  past.push(structuredClone(sheltered ? back : from));
  const { other: _, haven: _h, witness: _v, ...left } = w;
  back.other = structuredClone(left);
  back.side = 1 - (w.side ?? 0);
  delete back.pane; delete back.other.pane; // a window joins two presents; rewriting one closes it
  back.stamp = w.stamp;
  return back;
}
/** step into the other reality; the one you leave keeps running */
export function cross(w: World): World {
  const o = w.other;
  if (!o) return w;
  delete w.other;
  o.other = w;
  o.stamp = w.stamp;
  return o;
}
/** carry post k out of this reality and into the other: matter leaves one world and is added to the other */
export function ferry(w: World, k: number, x: number, y: number): World {
  const o = w.other, p = postsOf(w)[k];
  if (!o || !p || p.gone) return w;
  p.gone = true; p.left = w.t;
  const tick = k < BEACONS.length ? k : p.tick;
  postsOf(o).push({ x, y, came: o.t, ...(p.w ? { w: p.w } : {}), ...(p.by === undefined ? {} : { by: p.by }), ...(tick === undefined ? {} : { tick }) });
  return cross(w);
}
/** a post reaches a mind that has no place for it, by its voice or by touch */
function found(w: World, m: Mind, k: number, x: number, y: number): void {
  if (postsOf(w)[k]?.came === undefined || mapOf(m)[k]) return;
  mapOf(m)[k] = [x, y];
  m.seek = [x, y];
  remember(w, m, m.beyond ? "a post from nowhere: the other world sent it" : "a post from nowhere. None of us set it");
  sign(w, m, k);
}
export const realityName = (side = 0): string => side ? "B" : "A";
/** what the reality you are not in currently holds */
export const otherLine = (o: World): string =>
  `Reality ${realityName(o.side)}: signals ${o.speed}; ${o.minds.map((m) => `${m.name} ${m.belief === null ? "?" : m.belief.toFixed(0)}`).join(", ")}`;
/** something no law of travel can explain */
function tear(w: World, m: Mind, text: string): void {
  if (w.t - (m.torn ?? -99) > 1) remember(w, m, text);
  m.torn = w.t;
}

function foretell(w: World, m: Mind, p: Pulse): void {
  if (p.from === undefined || p.n === undefined || p.n - w.t < 1.5) return;
  m.turns = true;
  const old = mapOf(m)[p.from], moved = !!old && Math.hypot(old[0] - p.x, old[1] - p.y) > 40, f = m.ahead;
  // one expectation at a time; news of a change outranks news that nothing changes
  if (f && (f.got === undefined ? f.moved || !moved : w.t - f.end! < 6)) return;
  m.ahead = { k: p.from, n: p.n, at: [p.x, p.y], go: !m.forks, moved };
  remember(w, m, m.forks ? "a future again. I will wait and see" : `time runs back: post due there in ${(p.n - w.t).toFixed(0)}s`);
}
/** the foretold signal itself arrives, and is held against what was heard early */
function fulfil(w: World, m: Mind, p: Pulse): void {
  const f = m.ahead;
  if (!f || f.got !== undefined || p.from !== f.k || p.n !== f.n || p.thru || p.leak) return;
  f.got = Math.hypot(f.at[0] - p.x, f.at[1] - p.y) <= 40;
  f.end = w.t;
  if (!f.got) m.forks = true;
  remember(w, m, f.got ? "it came as I foretold" : "wrong. What I heard early need not happen");
}

/** words reach a mind: it keeps them, and notes where they clash with what it believes */
function hear(w: World, m: Mind, k: Talk): void {
  m.news ??= [null, null, null, null];
  m.news[k.who] = { v: k.v, asOf: k.asOf, judged: false };
  m.ear = { t: w.t, who: k.who, v: k.v, age: w.t - k.asOf };
  if (m.belief === null || agree(k.v, m.belief)) return;
  const why = k.asOf <= (m.dated ?? -99) ? "old news" : trustIn(m, k.who) < TRUSTED ? "I doubt it" : "I'll check";
  if (why === "I'll check" && inDark(w, m)) return; // nothing to check it with
  const note = `${k.who === YOU ? "you say" : `${speaker(w, k.who)} says`} ${k.v.toFixed(0)}: ${why}`;
  if (note !== m.noted) { m.noted = note; remember(w, m, note); }
}

/** with nothing to time, a mind goes by the freshest word of a speaker it trusts */
function lean(w: World, m: Mind): void {
  if (!inDark(w, m) || !m.news) return;
  let who = -1, best: News | null = null;
  m.news.forEach((n, i) => {
    if (n && trustIn(m, i) >= TRUSTED && n.asOf > (m.dated ?? -99) && (!best || n.asOf > best.asOf)) { best = n; who = i; }
  });
  const n = best as News | null;
  if (!n) return;
  if (m.belief === null || !agree(n.v, m.belief)) {
    remember(w, m, `I take ${who === YOU ? "your" : `${speaker(w, who)}'s`} word: ${n.v.toFixed(0)}`);
    m.belief = n.v;
    m.seen = [];
    m.doubt = [];
    m.teller = who;
  }
  m.dated = n.asOf;
}

/** something no mind could have done: enough of it and a mind asks whoever it was; a fresh one in time is the answer */
function sign(w: World, m: Mind, k: number): void {
  const s = (m.signs ??= []), last = s[s.length - 1];
  if (last && last.k === k && w.t - last.t < 8) { last.t = w.t; return; } // still the same event
  s.push({ t: w.t, k });
  if (s.length > 4) s.shift();
  if (m.asked !== undefined) {
    delete m.asked;
    m.knows = true;
    remember(w, m, "an answer. Someone is there");
  } else if (!m.knows && (s.length > 1 || m.told)) {
    const i = w.minds.indexOf(m);
    m.asked = w.t;
    remember(w, m, "none of us did that. Give me a sign");
    w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], plea: i });
  }
}

/** a mind spends stone to stand a post of its own close by, so that its tests come back sooner */
function raise(w: World, m: Mind, i: number): number | null {
  const posts = postsOf(w);
  if (stoneLeft(w) < 1 || energyOf(w) < STONE_COST || posts.some((p) => p.by === i && !p.gone)) return null;
  const a = Math.atan2(H / 2 - m.y, W / 2 - m.x), x = m.x + Math.cos(a) * 90, y = m.y + Math.sin(a) * 90;
  posts.push({ x, y, by: i });
  w.stone = stoneLeft(w) - 1;
  w.energy = energyOf(w) - STONE_COST;
  mapOf(m)[posts.length - 1] = [x, y];
  remember(w, m, "posts are far: I raise a stone");
  return posts.length - 1;
}

/** with a doubt, someone else's word, or nothing to time, a curious mind calls to the nearest post and listens */
function inquire(w: World, m: Mind, i: number): void {
  if (!w.curious) return;
  if (m.probe) {
    if (w.t - m.probe.t < 45) return;
    if (postsOf(w)[m.probe.post]?.by === i) { mapOf(m)[m.probe.post] = null; remember(w, m, "my stone never answered"); }
    delete m.probe;
  }
  const why = m.doubt.length || m.odd ? "doubt" : m.teller != null ? "hearsay" : w.t - (m.felt ?? 0) > QUIET ? "quiet" : null;
  if (!why || w.t - (m.tested ?? -99) < 3 + i) return;
  const far = Array.from(mapOf(m), (s, k) => s && k !== m.odd?.post ? Math.hypot(s[0] - m.x, s[1] - m.y) : Infinity);
  let post = far.indexOf(Math.min(...far));
  if (!(far[post]! <= FAR)) post = raise(w, m, i) ?? post;
  if (post < 0) return;
  m.probe = { t: w.t, x: m.x, y: m.y, post, why };
  if (why !== "quiet") remember(w, m, why === "doubt" ? "not sure: I call and listen" : "only their word: I'll test it");
  w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], call: i, post });
}

/** a call bounces off its post; the caller times the round trip from where it stood to where it now stands */
function answer(w: World, p: Pulse, echoes: Pulse[]): void {
  const i = p.call!, m = w.minds[i]!, stone = postsOf(w)[p.post!]!;
  if (!stone) return; // a call from the other future, to a post never raised in this one
  const { x: bx, y: by } = stone;
  if (p.sent === undefined && stone.gone) return;
  const leg = p.sent === undefined ? reach({ x: bx, y: by, w: stone.w ?? 0 }, p.x, p.y) + drag(w, p, bx, by) : reach(p, m.x, m.y) + drag(w, p, m.x, m.y);
  if (p.done || p.r < leg) return;
  p.done = true;
  if (p.sent === undefined ? blocked(w, p, bx, by) : blocked(w, p, m.x, m.y)) return;
  const at = w.t - (p.r - leg) / w.speed;
  if (p.sent === undefined) {
    echoes.push({ x: bx, y: by, t0: at, r: p.r - leg, yours: false, heard: [], call: i, post: p.post!, sent: p.t0, w: stone.w ?? 0 });
    return;
  }
  if (p.sent > w.t) { tear(w, m, `my echo, ${(p.sent - w.t).toFixed(0)}s before I call`); return; }
  const q = m.probe;
  if (!q || q.t !== p.sent) return;
  delete m.probe;
  m.tested = w.t;
  m.tests = (m.tests ?? 0) + 1;
  // it reckons with where it believes the post stands, not where the post is
  const known = mapOf(m)[p.post!];
  if (!known) return;
  const k = p.post!, a = Math.hypot(known[0] - q.x, known[1] - q.y), b = Math.hypot(known[0] - m.x, known[1] - m.y);
  const h = m.deep?.[k] ?? 0, d = Math.hypot(a, h) + Math.hypot(b, h);
  if (d < 60) return;
  const took = (at - q.t) * (1 + (random(w) + random(w) + random(w) - 1.5) * 2 * m.blur), v = d / took;
  // a stone of its own that disagrees with fresh light: it blames the stone before the law
  if (stone.by === i && m.belief !== null && w.t - (m.felt ?? -99) <= QUIET && !fits(d / v, d, m.belief, m) && !(m.doubt.length && fits(d / v, d, m.doubt[0]!, m))) {
    mapOf(m)[p.post!] = null;
    remember(w, m, "my stone is not where I left it");
    sign(w, m, k);
    return;
  }
  if (q.why !== "quiet" || m.belief === null) remember(w, m, `my echo says ${v.toFixed(0)}`);
  const odd = m.odd, holds = m.belief !== null && fits(took, d, m.belief, m);
  // one echo off its prediction has two explanations: the law, or that post. Another post can tell them apart.
  if (!odd && m.belief !== null && !holds) {
    m.odd = { post: k, v, d: a + b, took };
    remember(w, m, "that echo is off: the law, or the post?");
    return;
  }
  if (odd && odd.post !== k) {
    delete m.odd;
    if (holds) {
      const half = m.belief! * odd.took / 2, flat = odd.d / 2, out = Math.sqrt(Math.max(0, half * half - flat * flat));
      const was = m.deep?.[odd.post] ?? 0;
      (m.deep ??= [])[odd.post] = out < 90 ? 0 : out;
      if (out >= 90) remember(w, m, `the law holds. That post is ${out.toFixed(0)} away where I can't see`);
      else if (was) remember(w, m, "the hidden post has come back");
      else { mapOf(m)[odd.post] = null; remember(w, m, "the law holds: that post is not where I thought"); }
      if (out >= 90 || !was) sign(w, m, odd.post);
    } else observe(w, m, odd.v, odd.d);
  }
  observe(w, m, v, d);
}

/** a post it was silent about speaks again: moving having helped points to something in the way */
function heardPost(w: World, m: Mind, k: number): void {
  (m.last ??= [])[k] = w.t;
  const h = m.hush;
  if (!h || h.k !== k) return;
  delete m.hush;
  if (Math.hypot(m.x - h.x, m.y - h.y) > 25) {
    m.walled = (m.walled ?? 0) + 1;
    remember(w, m, "I hear it from here: something stood between");
    sign(w, m, -1);
  } else remember(w, m, "that post speaks again. Whatever hid it has gone");
}

/** one post silent while others speak needs explaining, so it walks sideways to find out */
function listen(w: World, m: Mind): void {
  const h = m.hush;
  if (h) {
    if (w.t - h.t <= SEARCH) return;
    delete m.hush;
    m.last![h.k] = null;
    const spot = mapOf(m)[h.k];
    if (!spot || m.two) { remember(w, m, "still silent. Hidden or gone? I can't tell"); return; }
    m.two = { k: h.k, t: w.t, at: [spot, spot], got: [false, false] };
    m.missing = true;
    w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [w.minds.indexOf(m)], call: w.minds.indexOf(m), post: h.k, aim: spot });
    remember(w, m, "still silent. I call to where it stood");
    return;
  }
  const last = m.last;
  if (!last) return;
  const k = last.findIndex((t) => t != null && w.t - t > SILENT);
  if (k < 0 || !last.some((t) => t != null && w.t - t < 6)) return;
  const at = mapOf(m)[k];
  if (!at) return;
  m.hush = { k, t: w.t, x: m.x, y: m.y };
  m.heading = Math.atan2(at[1] - m.y, at[0] - m.x) + Math.PI / 2;
  remember(w, m, "one post fell silent, not the others. I move to look");
}

const near = (a: [number, number], x: number, y: number): boolean => Math.hypot(a[0] - x, a[1] - y) < 40;

/** a signal says where it set out. One post that keeps swapping between two places is not one post: true if it won't trust this arrival */
function placed(w: World, m: Mind, i: number, k: number, x: number, y: number, out: Pulse[]): boolean {
  if (m.beyond?.some((a) => near(a, x, y))) return true;
  const s = ((m.spots ??= [])[k] ??= { at: [x, y], flips: 0, t: w.t });
  if (near(s.at, x, y)) return m.two?.k === k;
  s.flips = s.was && near(s.was, x, y) && w.t - s.t < 20 ? s.flips + 1 : 0;
  s.was = s.at; s.at = [x, y]; s.t = w.t;
  if (m.two || s.flips < 2) return m.two?.k === k;
  m.two = { k, t: w.t, at: [s.was, s.at], got: [false, false] };
  remember(w, m, "one post in two places? I call to both");
  for (const aim of m.two.at) out.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], call: i, post: k, aim });
  return true;
}

/** only matter returns a call: signals cross between realities, posts do not */
function aimed(w: World, p: Pulse, echoes: Pulse[]): void {
  const m = w.minds[p.call!]!, aim = p.aim!;
  if (p.done) return;
  if (p.sent === undefined) {
    const s = postsOf(w).find((q) => !q.gone && near(aim, q.x, q.y));
    if (!s) return;
    const leg = reach(s, p.x, p.y);
    if (p.r < leg) return;
    p.done = true;
    if (!blocked(w, p, s.x, s.y)) echoes.push({ x: s.x, y: s.y, t0: w.t, r: p.r - leg, yours: false, heard: [], call: p.call!, post: p.post!, aim, sent: p.t0, w: s.w ?? 0 });
    return;
  }
  if (p.r < reach(p, m.x, m.y)) return;
  p.done = true;
  const q = m.two;
  if (q && q.t === p.sent && !blocked(w, p, m.x, m.y)) q.got[near(q.at[0]!, aim[0], aim[1]) ? 0 : 1] = true;
}

function weigh(w: World, m: Mind): void {
  const q = m.two;
  if (!q || w.t - q.t < SEARCH) return;
  delete m.two;
  if (m.spots) m.spots[q.k] = null;
  const [a, b] = q.got;
  if (m.missing) {
    delete m.missing;
    if (!a && !b) mapOf(m)[q.k] = null;
    remember(w, m, a || b ? "it still stands: only its voice was lost" : "no echo where it stood. It left the world");
    return;
  }
  if (a === b) { remember(w, m, a ? "both answer. Two posts after all" : "neither answers. I can't tell"); return; }
  m.beyond = [...(m.beyond ?? []), q.at[a ? 1 : 0]!].slice(-4);
  mapOf(m)[q.k] = q.at[a ? 0 : 1]!;
  remember(w, m, "an empty voice: there is another world");
  // what it took for a hand at that post has a better explanation now
  if (m.signs?.some((s) => s.k === q.k)) {
    m.signs = m.signs.filter((s) => s.k !== q.k);
    if (m.asked === undefined && !m.knows) return;
    delete m.asked;
    delete m.knows;
    remember(w, m, "that was the other world, not a hand");
  }
}

/** a post pushed deep enough into the fourth direction is heard in the reality alongside */
function spill(from: World, to: World): void {
  for (const p of from.pulses) {
    if (p.from === undefined || !p.w || p.ghost || p.thru || p.leak) continue;
    p.thru = true;
    to.pulses.push({ ...p, t0: to.t - (from.t - p.t0), heard: [], n: undefined, thru: false, leak: true });
  }
}

/** you say what the speed is, true or not; it travels like any signal */
export function tell(w: World, x: number, y: number, v: number): void {
  w.pulses.push({ x, y, t0: w.t, r: 0, yours: true, heard: [], talk: { who: YOU, v, asOf: w.t } });
}

/** your bare call */
export function shout(w: World, x: number, y: number, deep = 0): void {
  send(w, x, y, true); w.pulses[w.pulses.length - 1]!.w = deep;
  w.called = { x, y, w: deep, t0: w.t };
  honour(w, x, y, deep, muse(w));
}
export function send(w: World, x: number, y: number, yours = false): void {
  w.pulses.push({ x, y, t0: w.t, r: 0, yours, heard: [] });
}

/** you, as this world holds you: where you stand and how far along the fourth direction */
export interface Walker { x: number; y: number; w: number }
export interface World { you?: Walker }
/** where a mind last saw you; gone: it saw you vanish; far: how far out of sight your call put you */
export interface Mind { met?: { x: number; y: number; t: number }; vanished?: { x: number; y: number; t: number; far?: number; checked?: boolean } }
export const SIGHT = 150, TRIP = 14;

/** what a mind says it found out of sight; only its word, unless the hearer saw something too */
export interface Tale { who: number; deep: number; saw: string }
export interface Pulse { tale?: Tale }
export interface Mind { w?: number; trip?: { until: number; you: boolean; post: boolean }; watched?: number[]; depth4?: number; doubted?: Tale }

function venture(w: World, m: Mind, i: number): void {
  const t = m.trip, v = m.vanished;
  if (!t) {
    if (!v?.checked || !v.far) return;
    m.w = v.far;
    m.trip = { until: w.t + TRIP, you: false, post: false };
    for (const o of w.minds) {
      if (o === m || o.trip || Math.hypot(o.x - m.x, o.y - m.y) > SIGHT || standing(w).some((q) => crossing(q, o.x, o.y, m.x, m.y) !== null)) continue;
      (o.watched ??= []).push(i);
      remember(w, o, `${m.name} vanished where it stood`);
    }
    remember(w, m, `I step ${v.far.toFixed(0)} the way the call went`);
    return;
  }
  const near = (x: number, y: number, d = 0): boolean => d > 0 && Math.hypot(x - m.x, y - m.y, d - m.w!) <= SIGHT;
  if (w.you && near(w.you.x, w.you.y, w.you.w)) t.you = true;
  if (postsOf(w).some((p) => !p.gone && near(p.x, p.y, p.w))) t.post = true;
  if (w.t < t.until) return;
  const tale: Tale = { who: i, deep: m.w!, saw: t.you ? "the walker" : t.post ? "a post" : "nothing" };
  delete m.trip; delete m.w; delete m.vanished;
  if (tale.saw !== "nothing") m.depth4 = tale.deep;
  remember(w, m, `back. ${tale.deep.toFixed(0)} deep I saw ${tale.saw}`);
  w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], tale });
}

/** believed if the hearer saw someone leave the world, or already trusts the teller well */
function judge(w: World, m: Mind, t: Tale): void {
  const who = w.minds[t.who]!.name;
  if (t.saw === "nothing") { remember(w, m, `${who} found nothing out there`); return; }
  if (m.vanished || m.watched?.includes(t.who) || trustIn(m, t.who) > 0.6) {
    m.depth4 = t.deep; delete m.doubted;
    if (m.vanished) m.vanished.far = t.deep;
    remember(w, m, `I believe ${who}: there is somewhere else`);
  } else { m.doubted = t; remember(w, m, `${who} speaks of somewhere else. I doubt it`); }
}

/** light carries only on the open ground: a mind sees you there, and can see you stop being there */
/** a mind that has seen matter move may move it too, to test its law. Others work out whose deed a move was */
export interface Deed { who: number; k: number; at: [number, number] }
export interface Haul { k: number; stage: "go" | "carry" | "back" | "wait"; from: [number, number]; to: [number, number]; t: number }
export interface Post { held?: number }
export interface Pulse { deed?: Deed }
export interface Mind { movable?: number; haul?: Haul; hauled?: number; claims?: (Deed & { t: number } | null)[]; blamed?: { k: number; at: [number, number]; t: number; by: number } }
const HAUL = 110;

function claim(w: World, m: Mind, c: Deed): void {
  (m.claims ??= [])[c.k] = { ...c, t: w.t };
  m.movable ??= w.t;
  const b = m.blamed;
  if (!b || b.by >= 0 || b.k !== c.k || w.t - b.t > 30 || !near(c.at, b.at[0], b.at[1])) return;
  b.by = c.who;
  remember(w, m, `so ${w.minds[c.who]!.name} moved it, not a stranger`);
  m.signs = (m.signs ?? []).filter((s) => s.k !== c.k);
  if (m.signs.length < 2 && !m.told) delete m.asked;
}

/** walk to a post, carry it off, walk back, and time its call from there */
function haul(w: World, m: Mind, i: number, dt: number): number | null {
  let h = m.haul;
  const posts = postsOf(w);
  if (!h) {
    if (m.movable === undefined || m.belief === null || w.t - m.movable < 6 || w.t - (m.hauled ?? -999) < 600) return null;
    if (m.asked !== undefined || m.seek || m.hush || m.warned || (m.vanished && !m.vanished.checked) || w.minds.some((o) => o.haul)) return null;
    let k = -1, best = Infinity;
    posts.forEach((p, j) => {
      const d = Math.hypot(p.x - m.x, p.y - m.y);
      const theirs = m.blamed?.k === j && m.blamed.by < 0 && w.t - m.blamed.t < 60; // it leaves a stranger's deed alone for a while
      if (theirs || p.gone || p.w || (j >= BEACONS.length && p.tick === undefined) || (w.you && near([p.x, p.y], w.you.x, w.you.y))) return;
      if (d < best) { best = d; k = j; }
    });
    if (k < 0) return null;
    const p = posts[k]!, a = Math.hypot(W / 2 - p.x, H / 2 - p.y) > 150 ? Math.atan2(H / 2 - p.y, W / 2 - p.x) + (random(w) - 0.5) * 2 : random(w) * 6.283;
    h = m.haul = { k, stage: "go", from: [p.x, p.y], to: [p.x + Math.cos(a) * HAUL, p.y + Math.sin(a) * HAUL], t: w.t };
    remember(w, m, "if matter can be moved, I can move it");
  }
  const p = posts[h.k]!, aim = h.stage === "carry" ? h.to : h.from;
  const lost = p.gone || (h.stage === "go" && !near(h.from, p.x, p.y));
  if (lost || w.t - h.t > 20) {
    if (p.held === i) delete p.held;
    delete m.haul; m.hauled = w.t;
    remember(w, m, "I gave up the test");
    return null;
  }
  const far = Math.hypot(aim[0] - m.x, aim[1] - m.y);
  m.heading = Math.atan2(aim[1] - m.y, aim[0] - m.x);
  if (h.stage === "wait") return 0;
  if (far > 6) { if (p.held === i) { p.x = m.x; p.y = m.y; } return Math.min(far, 40 * dt); }
  h.t = w.t;
  if (h.stage === "go") { p.held = i; h.stage = "carry"; }
  else if (h.stage === "carry") {
    delete p.held; p.x = m.x; p.y = m.y; h.to = [p.x, p.y]; h.stage = "back";
    mapOf(m)[h.k] = [p.x, p.y];
    const deed: Deed = { who: i, k: h.k, at: [p.x, p.y] };
    w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], deed });
    w.minds.forEach((o, j) => {
      if (j === i || o.trip || Math.hypot(o.x - m.x, o.y - m.y) > SIGHT || standing(w).some((q) => crossing(q, o.x, o.y, m.x, m.y) !== null)) return;
      remember(w, o, `I watched ${m.name} set a post down`);
      claim(w, o, deed);
    });
    remember(w, m, `I moved it. Its call should take ${(Math.hypot(h.from[0] - p.x, h.from[1] - p.y) / m.belief!).toFixed(1)}s`);
  } else h.stage = "wait";
  return 0;
}

function watch(w: World, m: Mind): void {
  const y = w.you;
  if (!y) return;
  if (!y.w) {
    if (Math.hypot(y.x - m.x, y.y - m.y) > SIGHT || standing(w).some((q) => crossing(q, m.x, m.y, y.x, y.y) !== null)) return;
    if (m.vanished) remember(w, m, "the walker is back, from where I can't see");
    else if (!m.met) remember(w, m, "a walker who is not one of us");
    delete m.vanished;
    m.met = { x: y.x, y: y.y, t: w.t };
  } else if (m.met && w.t - m.met.t < 0.5) {
    m.vanished = { x: m.met.x, y: m.met.y, t: w.t };
    delete m.met;
    remember(w, m, "the walker vanished where it stood");
    if (m.doubted) { remember(w, m, `so ${w.minds[m.doubted.who]!.name} told the truth`); m.depth4 = m.doubted.deep; delete m.doubted; }
    if (m.depth4) m.vanished.far = m.depth4;
    sign(w, m, -3);
  }
}

/** a mind that saw you go times your call: whatever delay the ground cannot explain must lie out of sight */
function account(w: World, m: Mind, p: Pulse, d: number): void {
  const v = m.vanished!;
  if (m.belief === null) { remember(w, m, "the walker's call. I cannot time it yet"); return; }
  const took = w.t - (p.r - d) / w.speed - p.t0;
  const far = Math.sqrt(Math.max(0, (m.belief * took) ** 2 - Math.hypot(m.x - p.x, m.y - p.y) ** 2));
  if (far > 90) { v.far = far; remember(w, m, `its call crossed ${far.toFixed(0)} unseen. It is here`); }
  else remember(w, m, "its call sounds near. Where is it?");
}

export function step(w: World, dt: number): void {
  w.t += dt;
  while (w.t >= w.next) {
    const k = Math.round(w.next / 1.4) % BEACONS.length;
    if (!w.dark) postsOf(w).forEach((b, j) => {
      if (b.gone || b.held !== undefined || (j !== k && b.tick !== k)) return;
      send(w, b.x, b.y); Object.assign(w.pulses[w.pulses.length - 1]!, { n: w.next, from: j, w: b.w ?? 0 });
    });
    w.next += 1.4;
  }
  const s = utter(w);
  if (s) w.pulses.push({ x: s[0], y: s[1], t0: w.t, r: 0, yours: false, heard: [], src: true });
  if (w.energy !== undefined) w.energy = Math.min(FULL, w.energy + dt);
  if (w.walls) w.walls = w.walls.filter((q) => q.down === undefined || w.t - q.down < 30);
  drain(w, dt, muse(w));
  for (const [i, m] of w.minds.entries()) {
    venture(w, m, i);
    if (m.trip) continue;
    const ox = m.x, oy = m.y;
    m.heading += (random(w) - 0.5) * dt * 2;
    let pace = m.asked !== undefined && !m.hush ? 0 : 9 * dt; // it stands still to wait for an answer
    const f = m.ahead;
    if (f && f.go && f.got === undefined) { // it hurries to where it expects the post to be
      const far = Math.hypot(f.at[0] - m.x, f.at[1] - m.y);
      m.heading = Math.atan2(f.at[1] - m.y, f.at[0] - m.x);
      pace = far > 40 ? 40 * dt : 0;
    }
    if (m.seek) { // it goes to see the new matter for itself
      const far = Math.hypot(m.seek[0] - m.x, m.seek[1] - m.y);
      m.heading = Math.atan2(m.seek[1] - m.y, m.seek[0] - m.x);
      pace = far > 45 ? 40 * dt : 0;
      if (!pace) { delete m.seek; remember(w, m, "I stand beside it. It is solid"); }
    }
    const s = m.warned;
    if (s?.go) { // it goes where its later self saw the post
      m.heading = Math.atan2(s.at[1] - m.y, s.at[0] - m.x);
      pace = Math.hypot(s.at[0] - m.x, s.at[1] - m.y) > 45 ? 40 * dt : 0;
    }
    const v = m.vanished;
    if (v && !v.checked) { // it walks to where you were
      const far = Math.hypot(v.x - m.x, v.y - m.y);
      m.heading = Math.atan2(v.y - m.y, v.x - m.x);
      pace = far > 25 ? 40 * dt : 0;
      if (!pace) { v.checked = true; remember(w, m, "only empty ground where it stood"); }
    }
    const sworn = scribe(w, m, i, dt) ?? tend(w, m, i, dt) ?? debate(w, m, i, dt) ?? foresee(w, m, i, dt);
    pace = sworn ?? survey(w, m, i, dt, muse(w)) ?? chase(w, m, i, dt) ?? attend(w, m, i, dt) ?? raiseEar(w, m, i, dt, postsOf(w), muse(w)) ?? haul(w, m, i, dt) ?? peer(w, m, dt) ?? pace;
    if (sworn === undefined && !(w.patch?.who === i && !w.patch.verdict) && attend(w, m, i, 0) === null && !m.haul && !m.mast && (!m.twin || m.twin.done !== undefined) && !m.seek && !m.warned?.go && !(m.vanished && !m.vanished.checked) && m.asked === undefined) pace = stalk(w, m, dt, muse(w)) ?? pace;
    watch(w, m);
    postsOf(w).forEach((p, j) => { if (!p.gone && !p.w && !p.ear && Math.hypot(p.x - m.x, p.y - m.y) < 60) found(w, m, j, p.x, p.y); });
    pace *= mire(w, m.x, m.y);
    m.x += Math.cos(m.heading) * pace;
    m.y += Math.sin(m.heading) * pace;
    if (m.x < 60 || m.x > W - 60 || m.y < 60 || m.y > H - 60) m.heading = Math.atan2(H / 2 - m.y, W / 2 - m.x);
    if (standing(w).some((q) => crossing(q, ox, oy, m.x, m.y) !== null)) { m.x = ox; m.y = oy; m.heading += Math.PI; }
  }
  lapse(w, muse(w));
  gossip(w, (a, b) => !standing(w).some((q) => crossing(q, a.x, a.y, b.x, b.y) !== null), muse(w));
  const echoes: Pulse[] = [];
  for (const p of w.pulses) {
    p.r += w.speed * dt;
    if (p.aim) { aimed(w, p, echoes); continue; }
    if (p.call !== undefined) { answer(w, p, echoes); continue; }
    w.minds.forEach((m, i) => {
      const d = reach(p, m.x, m.y);
      const eta = d + drag(w, p, m.x, m.y);
      if (p.heard.includes(i) || p.r < eta) return;
      p.heard.push(i);
      if (m.trip || blocked(w, p, m.x, m.y)) return;
      if (p.vision !== undefined) { told(w, i, m, p.vision, muse(w)); return; }
      const lived = p.ghost || p.leak || p.ahead ? null : p.src ? "voice" : p.act ? "deed" : isCall(p) ? "call" : null;
      if (lived) perceive(w, m, { k: lived, x: p.x, y: p.y, t: p.t0 });
      if (p.src) {
        if (p.ghost) return;
        const jit = 1 + (random(w) + random(w) + random(w) - 1.5) * 2 * m.blur;
        sample(w, i, m, p.x, p.y, 3, (w.t - (p.r - eta) / w.speed - p.t0) * jit, muse(w)); // it too says where and when
        heardIt(w, p.x, p.y, p.t0, muse(w)); return;
      }
      if (p.ping) { if (!p.leak) take(w, m, i, p.ping, postsOf(w), muse(w)); return; }
      if (isCall(p) || p.ahead) {
        if (!p.ahead && !p.w && !p.ghost) heardYou(w, p.x, p.y, p.t0, muse(w));
        const blur = (random(w) + random(w) + random(w) - 1.5) * 2 * m.blur;
        const ping: Ping = { id: p.t0, by: i, x: m.x, y: m.y, t: w.t - (p.r - eta) / w.speed + (d / w.speed) * blur, ...(p.ahead ? { ahead: true } : {}) };
        echoes.push(report(m.x, m.y, w.t, [i], ping));
        take(w, m, i, ping, postsOf(w), muse(w));
        if (!p.w && !p.ahead) notice(w, m, { t: p.t0, x: p.x, y: p.y }, muse(w)); // on the ground, a call is also a deed
      }
      if (p.warn) { if (p.warn.who === i) heed(w, m, p.warn); return; }
      if (p.deed) { claim(w, m, p.deed); return; }
      if (p.act) { if (!p.leak && !p.ghost) notice(w, m, { t: p.t0, x: p.x, y: p.y }, muse(w)); return; }
      if (p.tale) { judge(w, m, p.tale); return; }
      if (p.yours && p.w && !p.talk && !p.ghost && m.vanished) { account(w, m, p, d); return; }
      if (p.plea !== undefined) { if (!p.ghost && !m.knows) m.told = true; return; }
      if (p.from !== undefined && !p.ghost) heardPost(w, m, p.from);
      if (p.talk) {
        const ahead = p.talk.asOf - w.t;
        if (ahead > 0) tear(w, m, `${speaker(w, p.talk.who)} cites a time ${ahead.toFixed(0)}s from now`);
        else { hear(w, m, p.talk); if (p.talk.who === YOU) { notice(w, m, { t: p.t0, x: p.x, y: p.y }, muse(w)); sign(w, m, -2); } }
        return;
      }
      if (!p.ghost) fulfil(w, m, p);
      const n = m.warned;
      if (n && p.from === n.k && !p.ghost && !p.leak && Math.hypot(n.at[0] - p.x, n.at[1] - p.y) <= 40) { mapOf(m)[n.k] = [p.x, p.y]; settle(w, m, true); return; }
      if (p.from !== undefined && !p.ghost) {
        if (placed(w, m, i, p.from, p.x, p.y, echoes)) return;
        found(w, m, p.from, p.x, p.y);
        const old = mapOf(m)[p.from];
        const moved = old && Math.hypot(old[0] - p.x, old[1] - p.y) > 40;
        const c = moved ? m.claims?.[p.from] : null;
        const by = c && w.t - c.t < 60 && near(c.at, p.x, p.y) ? c.who : -1;
        if (moved) {
          m.movable ??= w.t;
          m.blamed = { k: p.from, at: [p.x, p.y], t: w.t, by };
          remember(w, m, "a post has moved");
          if (by < 0) cry(w, m, i, p.from, [p.x, p.y]); else remember(w, m, `${w.minds[by]!.name} did that`);
        }
        mapOf(m)[p.from] = [p.x, p.y];
        if (moved && by < 0) sign(w, m, p.from);
      }
      const sent = p.t0 - (w.t - (p.r - eta) / w.speed);
      const again = p.n !== undefined && (m.stamps ??= []).includes(p.n);
      if (p.n !== undefined && !again) m.stamps = [...m.stamps!.slice(-19), p.n];
      if (sent > 0) { tear(w, m, `felt it ${sent.toFixed(0)}s before it was sent`); if (p.ghost) foretell(w, m, p); return; }
      if (again) { tear(w, m, "that same signal, a second time"); return; }
      if (d < 60) return; // too close to time
      const took = w.t - (p.r - eta) / w.speed - p.t0;
      const err = (random(w) + random(w) + random(w) - 1.5) * 2 * m.blur;
      // it only knows what it has inferred about depth, not where the signal really set out
      const thinks = Math.hypot(m.x - p.x, m.y - p.y, p.from === undefined ? 0 : m.deep?.[p.from] ?? 0);
      if (p.from !== undefined && !p.w) sample(w, i, m, p.x, p.y, p.from, took * (1 + err), muse(w));
      const h = m.haul;
      if (h?.stage === "wait" && p.from === h.k && near(h.to, p.x, p.y) && m.belief !== null) {
        remember(w, m, fits(took * (1 + err), thinks, m.belief, m) ? "it came when I said. My law holds where I put it" : "it missed my time. My law is wrong");
        delete m.haul; m.hauled = w.t;
      }
      observe(w, m, thinks / (took * (1 + err)), thinks);
    });
    if (isCall(p) || p.ahead) for (const e of postsOf(w)) {
      const d = Math.hypot(e.x - p.x, e.y - p.y, (p.w ?? 0) - (e.w ?? 0));
      if (!e.ear || e.gone || e.held !== undefined || p.heard.includes(-1) || p.r < d) continue;
      p.heard.push(-1);
      if (!blocked(w, p, e.x, e.y)) echoes.push(report(e.x, e.y, w.t, [], { id: p.t0, by: -1, x: e.x, y: e.y, t: w.t - (p.r - d) / w.speed, ...(e.w ? { w: e.w } : {}), ...(p.ahead ? { ahead: true } : {}) }));
    }
  }
  verify(w, blocked, muse(w));
  w.minds.forEach((m, i) => {
    if (m.asked !== undefined && w.t - m.asked > WAIT) {
      delete m.asked;
      m.signs = [];
      m.told = false;
      remember(w, m, "no answer. Perhaps I imagined it");
    }
    if (m.trip) return;
    listen(w, m);
    if (m.ahead && m.ahead.got === undefined && w.t > m.ahead.n + 15) { delete m.ahead; remember(w, m, "the hour passed and nothing came"); }
    if (m.warned && w.t > m.warned.t + 15) settle(w, m, false);
    weigh(w, m);
    lean(w, m);
    inquire(w, m, i);
    if (m.belief === null) return;
    // it speaks at once when it changes its mind, and otherwise every few seconds
    const since = w.t - (m.saidAt ?? -99);
    if (since < 1 || (since < 5.5 + i && agree(m.belief, m.said!))) return;
    m.said = m.belief;
    m.saidAt = w.t;
    w.pulses.push({ x: m.x, y: m.y, t0: w.t, r: 0, yours: false, heard: [i], talk: { who: i, v: m.belief, asOf: m.dated ?? w.t } });
  });
  w.pulses.push(...echoes);
  w.pulses = w.pulses.filter((p) => p.r < 1150);
  if (w.other) { delete w.other.you; step(w.other, dt); spill(w, w.other); spill(w.other, w); meet(w, w.other); }
}

/** the longest stretch of an absence that is actually lived through, and the shortest that counts */
export const AWAY = 1800, BRIEF = 20;
export interface Away { gone: number; lived: number; lines: string[] }

/** the world goes on without you: run the absent stretch and note what the minds did in it */
export function live(w: World, gone: number): Away | null {
  delete w.you;
  if (!(gone >= BRIEF)) return null;
  const lived = Math.min(gone, AWAY), n = Math.ceil(lived / 0.05), from = w.t;
  const held = w.minds.map((m) => m.belief), ran = w.minds.map((m) => m.tests ?? 0), posts = postsOf(w).length;
  const turns: string[] = [], say = (v: number): string => v.toFixed(0);
  for (let i = 0; i < n; i++) {
    step(w, lived / n);
    w.minds.forEach((m, k) => {
      const was = held[k] ?? null, is = m.belief;
      if (is === null || (was !== null && agree(was, is))) return;
      held[k] = is;
      turns.push(`${say(w.t - from)}s in: ${m.name} ${was === null ? "settled on" : `gave up ${say(was)} for`} ${say(is)}`);
    });
  }
  const lines = turns.slice(-5);
  for (const p of postsOf(w).slice(posts)) if (p.by !== undefined) lines.push(`${w.minds[p.by]!.name} raised a stone`);
  w.minds.forEach((m, k) => {
    const did = (m.tests ?? 0) - ran[k]!;
    const view = m.belief === null ? "has no law yet" : `holds ${say(m.belief)}, ${agree(m.belief, w.speed) ? "which is right" : "which is wrong"}`;
    lines.push(`${m.name} ${view}${m.beyond ? ", knows of another world" : ""}${m.knows ? ", knows someone is there" : ""}${did ? ` (${did} experiment${did > 1 ? "s" : ""})` : ""}`);
  });
  if (w.other) lines.push(otherLine(w.other));
  return { gone, lived, lines };
}

/** a window standing in both realities at one spot; id tells one opening from the next */
export interface Pane { x: number; y: number; id: number }
export interface World { pane?: Pane }
export interface Mind { twin?: { pane: number; until: number; done?: number; met?: boolean; differs?: boolean } }
export const PANE = 30;
/** open a window at (x, y), or close the one that is open; it takes a second reality and energy */
export function pane(w: World, x: number, y: number): "open" | "shut" | "alone" | "spent" {
  const o = w.other;
  if (!o) return "alone";
  if (w.pane) { delete w.pane; delete o.pane; return "shut"; }
  if (energyOf(w) < PANE) return "spent";
  w.energy = energyOf(w) - PANE;
  w.pane = { x, y, id: w.t }; o.pane = { ...w.pane };
  return "open";
}
/** a mind that sees the window walks up to it and waits there a while */
function peer(w: World, m: Mind, dt: number): number | undefined {
  const g = w.pane;
  if (!g) return;
  const far = Math.hypot(g.x - m.x, g.y - m.y);
  if (m.twin?.pane !== g.id) {
    if (far > SIGHT || standing(w).some((q) => crossing(q, g.x, g.y, m.x, m.y) !== null)) return;
    m.twin = { pane: g.id, until: w.t + 30 };
    remember(w, m, "a window stands in the air. I go to look");
  }
  if (m.twin.done !== undefined) return m.twin.met && w.t - m.twin.done < 8 ? 0 : undefined; // it stays face to face a moment
  if (w.t > m.twin.until) { m.twin.done = w.t; remember(w, m, "through it, only ground. No one came"); return; }
  m.heading = Math.atan2(g.y - m.y, g.x - m.x);
  return far > 50 ? 40 * dt : 0;
}
/** what a mind can tell from its other self: the number it holds and where it says the posts stand */
function reflect(w: World, m: Mind, law: number | null, map: ([number, number] | null)[]): void {
  const t = m.twin!;
  const moved = mapOf(m).filter((a, k) => { const b = map[k]; return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 40; }).length;
  const split = m.belief !== null && law !== null && !agree(m.belief, law);
  t.done = w.t; t.met = true; t.differs = split || moved > 0;
  m.beyond ??= []; // it has now seen the other world for itself
  if (moved) remember(w, m, `it remembers ${moved} post${moved > 1 ? "s" : ""} elsewhere`);
  if (split) remember(w, m, `it measures ${law!.toFixed(0)}, I ${m.belief!.toFixed(0)}. Its world has its own law`);
  else if (!moved) remember(w, m, "nothing differs, yet there are two of us");
  remember(w, m, "through the window: myself");
}
/** two selves standing at the window at once see each other */
function meet(a: World, b: World): void {
  const g = a.pane;
  if (!g || b.pane?.id !== g.id) return;
  const there = (m: Mind): boolean => !m.trip && m.twin?.pane === g.id && m.twin.done === undefined && Math.hypot(g.x - m.x, g.y - m.y) <= 65;
  a.minds.forEach((m, i) => {
    const n = b.minds[i]!;
    if (!there(m) || !there(n)) return;
    const law = m.belief, map = [...mapOf(m)];
    reflect(a, m, n.belief, mapOf(n));
    reflect(b, n, law, map);
  });
}
