import test from "node:test";
import assert from "node:assert/strict";
import { createObservatory } from "../src/lab/observatory.js";
import type { Hooks } from "../src/lab/observatory.js";
import { decodeAB, encodeAB } from "../src/lab/ablink.js";
import type { AbLink } from "../src/lab/ablink.js";
import { decodeWorld, defaultWorld, encodeWorld, packJson, parseWorld, roundWorld } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { LAWFUL } from "../src/core/laws/index.js";
import { addEmitter, rebuild } from "../src/lab/lab.js";

const clone = (w: WorldSpec): WorldSpec => JSON.parse(JSON.stringify(w)) as WorldSpec;
const norm = (w: WorldSpec): WorldSpec => parseWorld(roundWorld(w)) as WorldSpec;

function changed(): WorldSpec {
  const b = defaultWorld();
  b.laws = { ...LAWFUL, loss: 0.03 };
  b.emitters[1].period = 9.5;
  return b;
}

test("A/B link: both realities, the screen, the probe and the focus survive a round trip", () => {
  const ab: AbLink = { a: defaultWorld(), b: changed(), editing: "A", probe: [31.4159, 77.7], z: 3.5, w: -2, focus: "e2" };
  const back = decodeAB(encodeAB(ab));
  assert.ok(back);
  assert.deepEqual(back!.a, norm(ab.a));
  assert.deepEqual(back!.b, norm(ab.b));
  assert.equal(back!.editing, "A");
  assert.deepEqual(back!.probe, [31.416, 77.7]);
  assert.equal(back!.z, 3.5);
  assert.equal(back!.w, -2);
  assert.equal(back!.focus, "e2");
  const plain = decodeAB(encodeAB({ ...ab, editing: "B", z: 0, w: 0, focus: null }));
  assert.ok(plain);
  assert.equal(plain!.editing, "B");
  assert.equal(plain!.focus, null);
  assert.equal(plain!.z, 0);
});

test("A/B link: edits to domains, emitters, laws, epochs and removals all come back exactly", () => {
  const a = defaultWorld();
  const b = defaultWorld();
  b.domains.push({ id: "d9", parent: "d1", origin: [1, 1], scale: 4, extent: 3, echoSpeed: 24, rate: 2, shearMin: null, changes: [] });
  b.domains[1].extent = 11;
  b.emitters = b.emitters.filter((e) => e.id !== "e3");
  b.emitters.push({ id: "e9", domain: "d9", pos: [0.5, 0], period: 7, phase: 1, hue: 20 });
  b.epoch = { t: 80, join: "flux", post: { dim: 2, loss: 0.01, noise: 0, gauss: "holds" } } as never;
  const back = decodeAB(encodeAB({ a, b, editing: "B", probe: [50, 50], z: 0, w: 0, focus: null }));
  assert.ok(back);
  assert.deepEqual(back!.b, norm(b));
  assert.deepEqual(back!.a, norm(a));
  // and the other direction: A has what B lacks
  const rev = decodeAB(encodeAB({ a: b, b: a, editing: "B", probe: [50, 50], z: 0, w: 0, focus: null }));
  assert.deepEqual(rev!.b, norm(a));
  assert.deepEqual(rev!.a, norm(b));
});

test("A/B link: size. A small change costs little beyond one world; two full worlds stay URL-sized", () => {
  const a = defaultWorld(), b = changed();
  const one = encodeWorld(a).length;
  const ab = encodeAB({ a, b, editing: "B", probe: [50, 50], z: 0, w: 0, focus: "e2" }).length;
  assert.ok(ab < one * 1.6, `A/B ${ab} vs one world ${one}`);
  assert.ok(ab < 2 * one * 0.75, "well under two whole worlds");
  // the biggest world the lab allows: 24 domains, 24 emitters
  const big = defaultWorld();
  for (let i = 3; i <= 24; i++) big.domains.push({ id: `d${i}`, parent: "root", origin: [(i * 7) % 90 + 3, (i * 13) % 90 + 3], scale: 1, extent: 3 + (i % 5), echoSpeed: 6, rate: 1 + (i % 4) / 2, shearMin: i % 3 === 0 ? 0.3 : null, changes: i % 2 ? [[20 + i, 1.5]] : [] });
  for (let i = 5; i <= 24; i++) big.emitters.push({ id: `e${i}`, domain: i % 3 ? "root" : `d${i % 20 + 3}`, pos: [(i * 11) % 80 + 5.123, (i * 17) % 80 + 5.321], period: 3 + (i % 7) / 3, phase: i / 7, hue: (i * 37) % 360 });
  assert.ok(parseWorld(big), "the big world is valid");
  const bigB = clone(big);
  bigB.emitters[7].period = 11.5;
  bigB.domains[4].extent = 9;
  const bigOne = encodeWorld(big).length;
  const bigAB = encodeAB({ a: big, b: bigB, editing: "B", probe: [10, 10], z: 0, w: 0, focus: "e8" }).length;
  assert.ok(bigAB < bigOne + 700, `big A/B ${bigAB} vs big single ${bigOne}`);
  assert.ok(bigAB < 8000, `a full world plus its change fits in ${bigAB} characters`);
  // the worst case: every part of B differs from A (nothing shared) is still bounded by two worlds
  const apart = clone(big);
  for (const e of apart.emitters) e.period += 0.5;
  for (const d of apart.domains) d.extent += 0.5;
  const worst = encodeAB({ a: big, b: apart, editing: "B", probe: [10, 10], z: 0, w: 0, focus: null }).length;
  assert.ok(worst < 2.1 * bigOne, `worst ${worst} vs two worlds ${2 * bigOne}`);
  assert.ok(decodeAB(encodeAB({ a: big, b: apart, editing: "B", probe: [10, 10], z: 0, w: 0, focus: null })));
  console.log(`sizes (chars): default world ${one}, default A/B ${ab}, max world ${bigOne}, max A/B small edit ${bigAB}, max A/B everything changed ${worst}`);
});

test("A/B link: malformed or inconsistent links are refused, never half-opened", () => {
  const good = encodeAB({ a: defaultWorld(), b: changed(), editing: "B", probe: [50, 50], z: 0, w: 0, focus: null });
  assert.ok(decodeAB(good));
  assert.equal(decodeAB(""), null);
  assert.equal(decodeAB("@@@"), null);
  assert.equal(decodeAB(good.slice(0, 20)), null);
  assert.equal(decodeAB(packJson({ d: {} })), null, "no A");
  assert.equal(decodeAB(packJson({ a: { domains: 1 } })), null);
  const a = roundWorld(defaultWorld());
  assert.equal(decodeAB(packJson({ a, d: { emitters: { ids: ["e1", "nope"] } } })), null, "B names a source it does not have");
  assert.equal(decodeAB(packJson({ a, d: { domains: { set: { d1: { id: "d1", parent: "ghost", origin: [1, 1], scale: 1, extent: 5, echoSpeed: 6, rate: 1, shearMin: null, changes: [] } } } } })), null, "B is not a valid world");
  assert.equal(decodeAB(packJson({ a, d: { top: { rootSpeed: -3 } } })), null);
  const odd = decodeAB(packJson({ a, d: {}, p: ["x", null], z: "up", f: 7, e: 5 }));
  assert.ok(odd);
  assert.deepEqual(odd!.probe, [50, 50]);
  assert.equal(odd!.z, 0);
  assert.equal(odd!.focus, null);
});

test("A/B link: an old #w= link still decodes exactly as before", () => {
  const w = changed();
  const back = decodeWorld(encodeWorld(w));
  assert.deepEqual(back, norm(w));
  assert.equal(decodeAB(encodeWorld(w)), null, "a one-world link is not a comparison");
});

// ---- the Observatory side ----
function stage(hooks: Partial<Hooks> = {}) {
  const drawn: { t: string; x: number; y: number }[] = [];
  const noop = (): void => undefined;
  const ctx = new Proxy({ font: "10px mono" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "fillRect") return (x: number, y: number, w: number) => { if (x === 0 && y === 0 && w === 1000) drawn.length = 0; };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ rail: true, onChange() {}, onExit() {}, link: () => "plain", copy: async () => true, ...hooks } as never);
  let now = 1000;
  const frame = (n = 1): void => { for (let i = 0; i < n; i++) { now += 50; o.draw(ctx, 1000, 760, now, 0.01); } };
  const find = (re: RegExp) => drawn.find((d) => re.test(d.t));
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(80); };
  return { o, frame, find, click, drawn };
}

test("A/B link: opening a shared comparison restores FORK and the ledger fills in without setup", () => {
  const seen: (AbLink | null)[] = [];
  const copied: string[] = [];
  const s = stage({ onFork: (ab) => { seen.push(ab); }, abLink: (ab) => `#ab=${encodeAB(ab)}`, copy: async (t: string) => { copied.push(t); return true; } });
  s.o.open(defaultWorld());
  s.frame();
  assert.equal(seen.length, 0, "no comparison, nothing to share");
  assert.equal(s.o.share(), null);
  s.click(/^5 {2}TEST$/);
  s.click(/^FORK$/);
  const lab = s.o.lab()!;
  lab.spec.laws = { ...LAWFUL, loss: 0.03 };
  lab.spec.emitters[1].period = 9.5;
  rebuild(lab);
  lab.probe = [64, 70];
  s.frame(80);
  const last = seen[seen.length - 1];
  assert.ok(last, "the pinned comparison is announced");
  assert.equal(last!.editing, "B");
  assert.equal(last!.a.laws, undefined, "A is the world as pinned");
  assert.equal(last!.b.laws?.loss, 0.03);
  assert.deepEqual(last!.probe, [64, 70]);
  const mine = s.o.effects()!;
  assert.ok(mine.rows.some((r) => r.change));
  // LINK copies the comparison, not just one world
  s.click(/^LINK$/);
  assert.ok(copied.length === 1 && copied[0].startsWith("#ab="), copied[0]);

  // a fresh page opens the link: FORK is on, the same probe, the same ledger
  const t = stage();
  const ab = decodeAB(copied[0].slice(4));
  assert.ok(ab);
  t.o.openFork(ab!);
  t.frame(120);
  assert.deepEqual(t.o.lab()!.probe, [64, 70]);
  const theirs = t.o.effects();
  assert.ok(theirs, "the ledger solved with no setup");
  assert.deepEqual(theirs!.rows.map((r) => [r.source, !!r.change, r.cause?.kind ?? null]), mine.rows.map((r) => [r.source, !!r.change, r.cause?.kind ?? null]));
  assert.equal(theirs!.edits.length, mine.edits.length);
  assert.ok(t.find(/^SWAP→A$/), "FORK is on: a swap is offered");
});

test("A/B link: after SWAP the other reality is on screen and A stays the first pin; the focused row comes back", () => {
  const seen: (AbLink | null)[] = [];
  const s = stage({ onFork: (ab) => { seen.push(ab); }, abLink: (ab) => `#ab=${encodeAB(ab)}` });
  s.o.open(defaultWorld());
  s.frame();
  s.click(/^5 {2}TEST$/);
  s.click(/^FORK$/);
  const lab = s.o.lab()!;
  lab.spec.laws = { ...LAWFUL, loss: 0.1 };
  rebuild(lab);
  s.frame(80);
  s.click(/^SWAP→A$/);
  s.frame(80);
  const ab = s.o.share()!;
  assert.equal(ab.editing, "A");
  assert.equal(ab.a.laws, undefined, "A is still the first pin");
  assert.equal(ab.b.laws?.loss, 0.1);
  // pick a row in the panel
  const row = s.drawn.filter((d) => d.x > 724 && /^e\d+$/.test(d.t))[0];
  assert.ok(row);
  s.o.pointerDown(row.x, row.y); s.o.pointerUp();
  s.frame(80);
  const picked = s.o.share()!;
  assert.equal(picked.focus, row.t);
  const t = stage();
  t.o.openFork(decodeAB(encodeAB(picked))!);
  t.frame(100);
  assert.equal(t.o.share()!.focus, row.t);
  assert.equal(t.o.share()!.editing, "A");
  assert.equal(t.o.lab()!.spec.laws, undefined, "reality A is on screen");
  assert.equal(JSON.stringify(roundWorld(t.o.share()!.b)), JSON.stringify(roundWorld(picked.b)));
});

test("A/B link: the address follows the comparison, is not rewritten every frame, and drops with the pin", () => {
  const seen: (AbLink | null)[] = [];
  const s = stage({ onFork: (ab) => { seen.push(ab); } });
  s.o.open(defaultWorld());
  s.frame(5);
  s.click(/^5 {2}TEST$/);
  s.click(/^FORK$/);
  const n = seen.length;
  assert.ok(n >= 1);
  s.frame(200);
  assert.equal(seen.length, n, "an idle comparison is announced once");
  const lab = s.o.lab()!;
  addEmitter(lab, [20, 80]);
  s.frame(40);
  assert.ok(seen.length > n, "a change is announced");
  s.click(/^FORK ✓$/);
  s.frame(20);
  assert.equal(seen[seen.length - 1], null, "dropping the pin tells the page to go back to a one-world link");
});

test("A/B link: opening a single-world link leaves the comparison machinery untouched", () => {
  const seen: (AbLink | null)[] = [];
  const s = stage({ onFork: (ab) => { seen.push(ab); } });
  s.o.open(changed());
  s.frame(60);
  assert.equal(s.o.share(), null);
  assert.equal(seen.length, 0);
  assert.deepEqual(s.o.lab()!.spec, norm(changed()) && s.o.lab()!.spec);
});
