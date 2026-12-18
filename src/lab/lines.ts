import type { LawFitResult } from "./lab.js";
import type { EpochAudit as RayAudit } from "../core/laws/index.js";

/** compact scientific format for the instrument lines */
export const sci = (x: number): string => (x === 0 ? "0" : Math.abs(x) >= 0.01 && Math.abs(x) < 1000 ? x.toPrecision(3) : x.toExponential(1));

/**
 * The LAWS and ECHO instrument lines as pure strings. `narrow` (phone widths) drops the connective words so the whole
 * reading fits at a legible size instead of shrinking to 8 px and losing its tail. Same numbers either way.
 */
const z = (x: number, eps = 5e-4): number => (Math.abs(x) < eps ? 0 : x);

/** a measured length exponent other than 1 is shown ("^1.5"): the law is not additive */
const powTag = (p: number | null): string => (p === null || p === 1 ? "" : `^${p}`);

/** PATH·BENT: how many of the measured paths were read along a bent route (nothing when every path was straight) */
const bentTag = (lf: LawFitResult, narrow: boolean): string =>
  lf.bent && lf.bent.routes > 0 ? (narrow ? ` · ${lf.bent.routes}/${lf.bent.of} bent` : ` · read along ${lf.bent.routes} of ${lf.bent.of} bent routes`) : "";

/** `then`: the line for the regime after an epoch, which also reports the fidelity lost per length in wells (`fades`) */
export function lawsLine(lf: LawFitResult, hidden: boolean, narrow: boolean, then = false): string {
  const fade = then && lf.noise !== null ? z(lf.noise).toFixed(3) + powTag(lf.noisePow) : null;
  const g = lf.guesses.map((q) => `D${q.dim}·${q.gauss}`).join(" | ") || "none of D2–D6";
  const ambiguous = lf.guesses.length > 1;
  if (narrow) {
    const ab = lf.fit.loss === null ? "no abs" : `abs ${z(lf.fit.loss).toFixed(3)}${powTag(lf.absorbPow)}`;
    // the declared pair is shown only when it disagrees with the fit (the line turns red then); otherwise it is among the guesses
    const gn = lf.guesses.map((q) => `D${q.dim}·${q.gauss}`).join("|") || "none of D2–D6";
    return `${lf.emitter} r^-${lf.fit.n.toFixed(2)} · ${ab}${fade === null ? "" : ` · fade ${fade}`} · ${gn}${ambiguous ? " ?" : ""}${hidden || lf.consistent ? "" : ` ✗ set D${lf.declared.dim}·${lf.declared.gauss}`}${bentTag(lf, true)}`;
  }
  const ab = lf.fit.loss === null ? "absorption: no path crossed a domain" : `absorbs ${z(lf.fit.loss).toFixed(3)}/len${powTag(lf.absorbPow)}`;
  return `${lf.emitter} spreads r^-${lf.fit.n.toFixed(2)} · ${ab}${fade === null ? "" : ` · fades ${fade}/len`} · fits ${g} ${hidden ? "" : ` · declared D${lf.declared.dim}·${lf.declared.gauss}`}${ambiguous ? " · intensity alone cannot choose" : ""}${bentTag(lf, false)}`;
}

export function echoLine(lf: LawFitResult, narrow: boolean): string {
  const c = lf.delay ? lf.delay.c.toFixed(2) : "?";
  if (narrow) {
    const sp = (lf.delay ? lf.delay.speeds.map((q) => `${q.domain}×${q.factor.toFixed(2)}`).join(" ") : "") || "no domain";
    return `${lf.emitter} c ${c} · ${sp} · noise ${lf.noise === null ? "—" : z(lf.noise).toFixed(3) + powTag(lf.noisePow)}`;
  }
  const sp = lf.delay ? lf.delay.speeds.map((q) => `${q.domain} ×${q.factor.toFixed(2)}`).join(" · ") : "no domain crossed";
  return `${lf.emitter} echo c ${c} · speed by domain: ${sp} · fidelity loss ${lf.noise === null ? "no well crossed" : `${z(lf.noise).toFixed(3)}/len${powTag(lf.noisePow)}`}`;
}

/** The energy-audit line: what the emitter's latest pulse delivers along the chord to the probe, and whether the laws balance. */
export function auditLine(emitter: string, a: RayAudit, narrow: boolean): string {
  const pct = (a.relResidual * 100).toFixed(1);
  const ep = a.epoch ? ` · epoch r${a.epoch.rc.toFixed(0)} ${a.epoch.join} ${a.epoch.jump === 0 ? "±0" : `${a.epoch.jump > 0 ? "+" : ""}${(a.epoch.jump * 100).toFixed(0)}%`}${a.epoch.crossings && a.epoch.crossings > 1 ? ` ×${a.epoch.crossings}` : ""}` : "";
  const solving = a.solving ? " · straight line while the route solves" : "";
  if (narrow) {
    const p0 = (a.relResidual * 100).toFixed(0);
    const v = a.verdict === "conserved" ? "✓ energy" : a.verdict === "created" ? `✗ CREATED +${p0}%` : `✗ DESTROYED ${p0}%`;
    return `${emitter} r${a.r.toFixed(0)}${a.straight === undefined ? "" : " bent"} · ${v} · flux ${sci(a.intensity)} · fid ${(a.fidelity * 100).toFixed(0)}% · abs ${sci(a.absorbedTotal)}${ep}${solving}`;
  }
  const verdict = a.verdict === "conserved" ? "energy ✓ conserved"
    : a.verdict === "created" ? `energy ✗ CREATED +${pct}%` : `energy ✗ DESTROYED ${pct}%`;
  const length = a.straight === undefined ? `r ${a.r.toFixed(0)}` : `bent ${a.r.toFixed(0)} (straight ${a.straight.toFixed(0)})`;
  return `${emitter}→probe ${length} · ${verdict} · flux ${sci(a.intensity)} · fidelity ${(a.fidelity * 100).toFixed(0)}% · absorbed ${sci(a.absorbedTotal)}${ep}${solving}`;
}
