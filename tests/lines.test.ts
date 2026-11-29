import test from "node:test";
import assert from "node:assert/strict";
import { auditLine, echoLine, lawsLine } from "../src/lab/lines.js";
import { auditEmitter } from "../src/lab/lab.js";
import { lawFit, newLab, cycleLaw } from "../src/lab/lab.js";
import { defaultWorld } from "../src/lab/world.js";
import type { LawFitResult } from "../src/lab/lab.js";

function fit(): LawFitResult {
  const lab = newLab(defaultWorld());
  lab.t = 60;
  const lf = lawFit(lab, "e1");
  assert.ok(lf);
  return lf as LawFitResult;
}

test("lines: wide wording is the original wording", () => {
  const lf = fit();
  assert.match(lawsLine(lf, false, false), /^e1 spreads r\^-[\d.]+ · .* · fits D2·holds.* · declared D2·holds/);
  assert.match(echoLine(lf, false), /^e1 echo c [\d.?]+ · speed by domain: .* · fidelity loss /);
  assert.doesNotMatch(lawsLine(lf, true, false), /declared/);
});

test("lines: narrow lines fit a 390 px phone at 9 px or larger (mono 0.6 em = 5.4 px per char, 318 px of room)", () => {
  const room = Math.floor((390 - 72) / 5.4);
  const lab = newLab(defaultWorld());
  for (const laws of [0, 1, 2, 3, 4, 5, 6]) {
    if (laws > 0) cycleLaw(lab, (["time", "medium", "dim", "loss", "noise", "gauss"] as const)[(laws - 1) % 6]);
    lab.t = 60;
    for (const id of ["e1", "e2", "e3", "e4"]) {
      const lf = lawFit(lab, id);
      if (!lf) continue;
      for (const hidden of [false, true]) {
        const l = lawsLine(lf, hidden, true), e = echoLine(lf, true);
        assert.ok(l.length <= room, `LAWS ${l.length} > ${room}: ${l}`);
        assert.ok(e.length <= room, `ECHO ${e.length} > ${room}: ${e}`);
        assert.ok(l.length < lawsLine(lf, hidden, false).length && e.length < echoLine(lf, false).length);
      }
    }
  }
});

test("lines: narrow keeps the same numbers", () => {
  const lf = fit(), n = lf.fit.n.toFixed(2);
  assert.ok(lawsLine(lf, false, true).includes(`r^-${n}`) && lawsLine(lf, false, false).includes(`r^-${n}`));
  assert.ok(echoLine(lf, true).includes(`c ${lf.delay?.c.toFixed(2)}`));
});

test("lines: the energy audit line is shorter on phones, keeps the verdict, and fits 390 px at 9 px or larger in every law state", () => {
  const room = Math.floor((390 - 72) / 5.4);
  const lab = newLab(defaultWorld());
  lab.t = 60;
  const seen = new Set<string>();
  for (const key of ["gauss", "gauss", "gauss", "loss", "loss", "loss", "noise", "dim"] as const) {
    cycleLaw(lab, key);
    const au = auditEmitter(lab, "e1");
    assert.ok(au);
    const a = au!.audit, wide = auditLine("e1", a, false), narrow = auditLine("e1", a, true);
    seen.add(a.verdict);
    assert.ok(narrow.length < wide.length);
    assert.ok(narrow.length <= room, `AUDIT ${narrow.length} > ${room}: ${narrow}`);
    assert.ok(narrow.includes(a.verdict === "conserved" ? "✓" : a.verdict.toUpperCase()));
  }
  assert.ok(seen.size >= 2, "both a conserving and a broken law state were exercised");
});
