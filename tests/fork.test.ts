import test from "node:test";
import assert from "node:assert/strict";
import { newLab, rebuild } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { forkLab, swapFork, tellAt, tellLine } from "../src/lab/fork.js";
import { LAWFUL } from "../src/core/laws/index.js";
import { defaultWorld, validate } from "../src/lab/world.js";
import type { WorldSpec } from "../src/lab/world.js";
import { createObservatory } from "../src/lab/observatory.js";

/** uniform root speed 6; e1 lives in a small clock domain on the left, e2 is free on the right */
const world = (): WorldSpec => ({
  v: 1, rootSpeed: 6,
  domains: [{ id: "c", parent: "root", origin: [10, 50], scale: 1, extent: 4, echoSpeed: 6, rate: 1, shearMin: null, changes: [] }],
  emitters: [
    { id: "e1", domain: "c", pos: [0, 0], period: 5, phase: 0, hue: 10 },
    { id: "e2", domain: "root", pos: [95, 50], period: 7, phase: 1, hue: 200 },
  ],
});
/** reality A = the world as it was; reality B = the same world after `edit` */
function forked(edit: (s: WorldSpec) => void): [Lab, Lab] {
  const b = newLab(world()), a = forkLab(b);
  edit(b.spec); rebuild(b); b.probe = [70, 50];
  return [a, b];
}

test("fork: identical realities are never told apart", () => {
  const [a, b] = forked(() => undefined);
  assert.equal(tellAt(a, b), null);
  assert.match(tellLine(null, 40), /no measurement separates A from B/);
});

test("fork: a change in time is known only after its news arrives, never before", () => {
  const [a, b] = forked((s) => { s.domains[0].changes.push([40, 2]); });
  const tell = tellAt(a, b)!;
  assert.equal(tell.source, "e1");
  assert.equal(tell.channel, "time");
  assert.ok(tell.t >= 40 + 56 / 6, `news outran the signal: ${tell.t}`);
  assert.match(tellLine(tell, 45), /no difference yet · first tell at t/);
  assert.match(tellLine(tell, 60), /knows since t .* e1 arrives {2}A .* \/ B /);
  // farther from the change, later knowledge
  assert.ok(tellAt(a, b, [90, 50])!.t > tellAt(a, b, [30, 50])!.t);
  // the question is symmetric
  assert.equal(tellAt(b, a, [70, 50])!.t, tell.t);
});

test("fork: clocks can agree while strength gives the change away", () => {
  const [a, b] = forked((s) => { s.laws = { ...LAWFUL, loss: 0.1 }; });
  const tell = tellAt(a, b)!;
  assert.equal(tell.channel, "strength");
  assert.equal(tell.a!.t, tell.b!.t);
  assert.ok(tell.b!.flux < tell.a!.flux);
  assert.match(tellLine(tell, 60), /strength/);
});

test("fork: an edit no signal to the probe crosses is invisible there and visible behind it", () => {
  const [a, b] = forked((s) => { s.domains.push({ id: "z", parent: "root", origin: [50, 90], scale: 1, extent: 5, echoSpeed: 6, rate: 4, shearMin: null, changes: [] }); });
  assert.equal(tellAt(a, b), null);
  assert.ok(tellAt(a, b, [50, 97]), "the lane bends what a point behind it hears");
});

test("fork: a source present in only one reality, and swapping realities loses nothing", () => {
  const [a, b] = forked((s) => { s.emitters = s.emitters.filter((e) => e.id !== "e2"); });
  const tell = tellAt(a, b)!;
  assert.equal(tell.b, null);
  assert.match(tellLine(tell, 200), /e2 reaches it only in A/);
  assert.match(tellLine(tell, 200, true), /only in B/);
  const edited = JSON.stringify(b.spec), pinned = JSON.stringify(a.spec);
  const other = swapFork(b, a);
  assert.equal(JSON.stringify(b.spec), pinned);
  assert.equal(JSON.stringify(other.spec), edited);
  assert.deepEqual(validate(b.spec), []);
  assert.equal(tellAt(other, b, [70, 50])!.t, tell.t);
});

test("fork observatory: pin, change a law, read the tell, swap, and RESET drops the fork", () => {
  const drawn: { t: string; x: number; y: number }[] = [];
  const noop = (): void => undefined;
  const ctx = (): CanvasRenderingContext2D => new Proxy({ font: "10px mono", textAlign: "left" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ onChange() {}, onExit() {}, link: () => "", copy: async () => true } as never);
  o.open(defaultWorld());
  const frame = (): void => { drawn.length = 0; o.draw(ctx(), 1000, 780, 1000, 0.01); };
  const find = (re: RegExp) => drawn.find((d) => re.test(d.t));
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(); };
  frame();
  o.lab()!.t = 40; frame();
  assert.equal(find(/^SWAP/), undefined);
  click(/^FORK$/);
  assert.ok(find(/A = B/));
  click(/^LOSS·0$/);
  assert.ok(find(/^FORK · editing B/));
  assert.ok(find(/^probe knows since t .* strength/), "loss changes strength, not time");
  click(/^SWAP→A$/);
  assert.equal(o.lab()!.spec.laws?.loss ?? 0, 0);
  assert.ok(find(/^FORK · editing A/) && find(/^SWAP→B$/));
  click(/^RESET$/);
  assert.equal(find(/^SWAP/), undefined);
  assert.ok(find(/^FORK$/));
});
