import test from "node:test";
import assert from "node:assert/strict";
import { newLab, rebuild, removeSel, addDomain, addRelay, adjust, moveSel } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { forkLab } from "../src/lab/fork.js";
import { causeText, changeText, diffEdits, effectsOf, proofText, transplant } from "../src/lab/effects.js";
import { LAWFUL } from "../src/core/laws/index.js";
import { defaultWorld, validate } from "../src/lab/world.js";
import type { DomainDef, WorldSpec } from "../src/lab/world.js";
import { createObservatory } from "../src/lab/observatory.js";

const region = (id: string, x: number, y: number, rate = 1): DomainDef => ({ id, parent: "root", origin: [x, y], scale: 1, extent: 6, echoSpeed: 6, rate, shearMin: null, changes: [] });
/** probe at (50,50); e1 comes from the left, e2 from the right */
const world = (): WorldSpec => ({
  v: 1, rootSpeed: 6, domains: [],
  emitters: [
    { id: "e1", domain: "root", pos: [5, 50], period: 5, phase: 0, hue: 10 },
    { id: "e2", domain: "root", pos: [95, 50], period: 7, phase: 1, hue: 200 },
  ],
});
function changed(edit: (b: Lab) => void, spec = world()): [Lab, Lab] {
  const b = newLab(spec), a = forkLab(b);
  edit(b); rebuild(b);
  return [a, b];
}
const row = (v: ReturnType<typeof effectsOf>, id: string) => v.rows.find((r) => r.source === id)!;

test("effects: nothing differs, nothing is claimed", () => {
  const [a, b] = changed((l) => { l.spec.laws = { ...LAWFUL }; });
  const v = effectsOf(a, b);
  assert.deepEqual(v.edits, []);
  assert.ok(v.rows.every((r) => !r.change && !r.cause && r.heard));
});

test("effects: the edit on a path is blamed for that source, and the other source is shown untouched", () => {
  const [a, b] = changed((l) => {
    l.spec.domains.push(region("near1", 25, 50, 3));
    l.spec.domains.push(region("aside", 50, 90, 3));
  });
  const v = effectsOf(a, b);
  assert.equal(v.edits.length, 2);
  const e1 = row(v, "e1"), e2 = row(v, "e2");
  assert.equal(v.rows[0], e1, "effects come first");
  assert.ok(e1.change && e1.change.b!.t < e1.change.a!.t);
  assert.match(changeText(e1.change), /^arrives .* sooner\)$/);
  assert.equal(causeText(e1.cause!), "cause: new fast region near1");
  assert.match(proofText(e1.cause!, "e1"), /undo it and e1 reads as A/);
  assert.match(e1.path, /^path crosses near1: 12 of 45 units$/);
  assert.equal(e2.change, null);
  assert.equal(e2.cause, null);
  assert.match(e2.path, /misses/);
});

test("effects: each source gets its own cause", () => {
  const [a, b] = changed((l) => { l.spec.domains.push(region("left", 25, 50, 3)); l.spec.domains.push(region("right", 75, 50, 0.5)); });
  const v = effectsOf(a, b);
  assert.equal(causeText(row(v, "e1").cause!), "cause: new fast region left");
  assert.equal(causeText(row(v, "e2").cause!), "cause: new region right");
});

test("effects: two edits that both shape one change are both named, never one alone", () => {
  const [a, b] = changed((l) => { l.spec.domains.push(region("one", 20, 50, 3)); l.spec.domains.push(region("two", 35, 50, 3)); });
  const e1 = row(effectsOf(a, b), "e1");
  assert.equal(e1.cause?.kind, "joint");
  assert.match(causeText(e1.cause!), /^shared by: new fast region one \+ new fast region two$/);
});

test("effects: a law changes strength but no arrival; a removed source is read as missing", () => {
  const spec = world();
  spec.domains.push(region("r", 25, 50));
  const [a, b] = changed((l) => { l.spec.laws = { ...LAWFUL, loss: 0.1 }; removeSel(l, { kind: "emitter", id: "e2" }); }, spec);
  const v = effectsOf(a, b);
  const e1 = row(v, "e1"), e2 = row(v, "e2");
  assert.equal(e1.change?.channels.arrival, undefined);
  assert.match(changeText(e1.change!), /^strength ×0\./);
  assert.equal(causeText(e1.cause!), "cause: law LOSS 0 → 0.1");
  assert.match(e1.path, /acts inside regions: 12 of its 45 units/);
  assert.equal(changeText(e2.change!), "reaches the probe only in A");
  assert.equal(causeText(e2.cause!), "cause: source e2 removed");
});

test("effects: a timed change is learned only after a signal can carry it", () => {
  const spec = world();
  spec.domains.push({ ...region("c", 5, 50), extent: 4 });
  spec.emitters[0].domain = "c"; spec.emitters[0].pos = [0, 0];
  const [a, b] = changed((l) => { l.spec.domains[0].changes.push([40, 2]); }, spec);
  const e1 = row(effectsOf(a, b), "e1");
  assert.ok(e1.change!.t >= 40 + 45 / 12, String(e1.change!.t));
  assert.equal(e1.path, "e1 sits inside c");
  assert.equal(causeText(e1.cause!), "cause: c clock drift");
});

test("effects: what cannot be undone alone is one edit, and undoing it gives a valid world", () => {
  const [a, b] = changed((l) => {
    const d = addDomain(l, "fast", [30, 50])!;
    addDomain(l, "micro", [30, 50]);
    addRelay(l, [60, 70], "e1");
    l.spec.emitters.push({ id: "in", domain: d, pos: [0, 0], period: 9, phase: 0, hue: 90 });
  });
  const edits = diffEdits(a.spec, b.spec);
  assert.equal(edits.length, 2, edits.map((e) => e.label).join(" | "));
  for (const e of edits) {
    const back = transplant(b.spec, a.spec, e);
    assert.ok(back, e.label);
    assert.deepEqual(validate(back!), []);
  }
  assert.ok(effectsOf(a, b).rows.every((r) => r.cause === null || r.cause.kind !== "unknown"));
});

test("effects: a relay names the leg its news crosses", () => {
  const spec = world();
  spec.emitters.push({ id: "r", domain: "root", pos: [50, 80], period: 5, phase: 0, hue: 90, relay: { from: "e1", delay: 1 } });
  const [a, b] = changed((l) => { l.spec.domains.push(region("leg", 27.5, 65, 3)); }, spec);
  const r = row(effectsOf(a, b), "r");
  assert.ok(r.change);
  assert.match(r.path, /^leg e1→r crosses leg: /);
  assert.equal(r.legsB.length, 2);
});

test("effects: moving the probe changes the list, and a source that moved is its own cause", () => {
  const [a, b] = changed((l) => { moveSel(l, { kind: "emitter", id: "e2" }, [70, 50]); adjust(l, { kind: "emitter", id: "e1" }, "period", 1); });
  const v = effectsOf(a, b);
  assert.equal(causeText(row(v, "e2").cause!), "cause: e2 moved");
  assert.match(causeText(row(v, "e1").cause!), /^cause: e1 period 5 → 5\.75$/);
});

test("effects observatory: the panel explains itself on opening, then lists effects beside the map; a row takes the focus", () => {
  const drawn: { t: string; x: number; y: number }[] = [];
  const noop = (): void => undefined;
  const ctx = new Proxy({ font: "10px mono", textAlign: "left" } as Record<string, unknown>, {
    get(t, k: string) {
      if (k === "fillText") return (s: string, x: number, y: number) => { drawn.push({ t: s, x, y }); };
      if (k === "clearRect" || k === "fillRect") return (x: number, y: number, w: number) => { if (x === 0 && y === 0 && w === 1000) drawn.length = 0; };
      if (k === "measureText") return (s: string) => ({ width: s.length * 6 });
      if (k === "createRadialGradient" || k === "createLinearGradient") return () => ({ addColorStop: noop });
      return k in t ? t[k] : noop;
    },
    set(t, k: string, v) { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const o = createObservatory({ rail: true, onChange() {}, onExit() {}, link: () => "", copy: async () => true } as never);
  o.open(defaultWorld());
  const frame = (n = 1): void => { for (let i = 0; i < n; i++) o.draw(ctx, 1000, 760, 1000, 0.01); };
  const find = (re: RegExp) => drawn.find((d) => re.test(d.t));
  const click = (re: RegExp): void => { const h = find(re); assert.ok(h, `button ${re}`); o.pointerDown(h!.x, h!.y); o.pointerUp(); frame(60); };
  frame();
  assert.ok(find(/What your change does/) && find(/^PIN THIS WORLD/), "up front since v1.83");
  click(/^5 {2}TEST$/);
  click(/^FORK$/);
  assert.ok(find(/nothing differs yet/));
  click(/^2 {2}LAWS/);
  click(/^LOSS·0$/);
  assert.ok(find(/^Changed: law LOSS/), "the ledger stays up on every step while A is pinned");
  assert.ok(find(/sources differ at the probe/));
  assert.ok(find(/^cause: law LOSS/) && find(/^strength ×/) && find(/^tested: undo it/));
  const v = o.effects()!;
  assert.equal(v.rows.length, 4);
  // the panel sits to the right of the map, never over it
  assert.ok(find(/What your change does/)!.x > o.toScreen([100, 0])[0]);
  for (const d of drawn) assert.ok(d.x <= 1000, d.t);
  const other = v.rows.filter((r) => r.change)[1];
  if (other) {
    const label = drawn.find((d) => d.t === other.source && d.x > o.toScreen([100, 0])[0])!;
    o.pointerDown(label.x, label.y); o.pointerUp(); frame();
    assert.ok(find(new RegExp(`undo it and ${other.source} reads as A`)));
  }
  click(/^RESET$/);
  assert.equal(find(/^Changed:/), undefined);
});
