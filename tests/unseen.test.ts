import test from "node:test";
import assert from "node:assert/strict";
import { adjust, moveSel, newLab } from "../src/lab/lab.js";
import type { Lab } from "../src/lab/lab.js";
import { asTrial, decodeTrial, encodeTrial, goalProblems } from "../src/lab/forge.js";
import { shelf } from "../src/lab/shelf.js";

const entry = () => shelf()[3].trial;
function play(edit: (l: Lab) => void) {
  const t = asTrial(entry()), l = newLab(t.world(0));
  l.t = t.t;
  edit(l);
  return t.check(l);
}
const patch = { kind: "domain" as const, id: "Q" };
const faster = (l: Lab) => { for (let i = 0; i < 5; i++) adjust(l, patch, "rate", 1); };

test("unseen: a changed clock on a line is heard; between the lines it is not", () => {
  assert.equal(play(() => {}).ok, false);
  assert.match(play(faster).status, /probe knows since/);
  const hidden = play((l) => { faster(l); moveSel(l, patch, [91.6, 67.2]); });
  assert.equal(hidden.ok, true, hidden.status);
  assert.equal(play((l) => { moveSel(l, patch, [91.6, 67.2]); }).ok, false, "moving alone changes nothing");
});

test("unseen: walking the probe or editing a source does not help, and the link holds", () => {
  assert.equal(play((l) => { faster(l); moveSel(l, { kind: "probe", id: "probe" }, [20, 70]); }).ok, false);
  assert.match(play((l) => { faster(l); moveSel(l, { kind: "emitter", id: "E" }, [96, 20]); }).status, /only the place and clock rate/);
  assert.ok(decodeTrial(encodeTrial(entry())));
  const w = entry().world;
  assert.ok(goalProblems(w, { kind: "unseen" }).length > 0);
  assert.ok(goalProblems({ ...w, emitters: [{ ...w.emitters[0], vx: 3 }] }, { kind: "unseen", target: "Q" }).length > 0);
});
