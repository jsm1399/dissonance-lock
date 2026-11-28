import test from "node:test";
import assert from "node:assert/strict";
import { wrapLines } from "../src/lab/wrap.js";

const m6 = (s: string): number => s.length * 6;
const LONG = "Click the world to move the probe. Pick a tool to build. Select an emitter for TRI · Keys 1-8 tools · Space play · ←/→ time · H heat · V spacetime · K cut pulse · U uncut · B bulk 3D/4D · Z/I depth · L link";

test("wrap: short text stays on one line, untouched", () => {
  assert.deepEqual(wrapLines(m6, "probe — drag it anywhere", 400, 2), ["probe — drag it anywhere"]);
  assert.deepEqual(wrapLines(m6, "", 400, 2), []);
});

test("wrap: never exceeds the line budget or the width, at any width from a phone to a desktop", () => {
  for (let w = 24; w <= 1200; w += 7) for (const lines of [1, 2, 3]) {
    const out = wrapLines(m6, LONG, w, lines);
    assert.ok(out.length >= 1 && out.length <= lines, `w=${w} lines=${lines}: ${out.length}`);
    for (const l of out) assert.ok(m6(l) <= Math.max(w, 12), `w=${w}: "${l}" is ${m6(l)} wide`);
  }
});

test("wrap: truncation ends in an ellipsis, complete text does not", () => {
  const cut = wrapLines(m6, LONG, 300, 2);
  assert.equal(cut.length, 2);
  assert.ok(cut[1].endsWith("…"));
  const all = wrapLines(m6, LONG, 300, 20);
  assert.ok(!all.some((l) => l.endsWith("…")));
  assert.equal(all.join(" "), LONG, "wrapping loses no words and adds none");
});

test("wrap: a single word wider than the line is cut, not overflowed", () => {
  const out = wrapLines(m6, "supercalifragilisticexpialidocious fits", 90, 2);
  assert.ok(out.length <= 2 && out.every((l) => m6(l) <= 90));
  assert.ok(out[0].endsWith("…"));
});
