import { fluxDensity, retain, shellEnergy, transmit } from "./laws.js";
import { TOL } from "./audit.js";
export const FRONT_COORD_MAX = 100;
export const FRONT_SPEED_MIN = 0.1;
export const FRONT_SPEED_MAX = 1000;
export const EPOCH_TMIN = 5;
export const EPOCH_TMAX = 240;
/** A world carries its first change plus at most this many later ones (v1.55: regimes in sequence). */
export const EPOCH_LATER_MAX = 3;
/** Consecutive changes are at least this many root seconds apart. */
export const EPOCH_GAP = 1;
/** The flux-side part of a lawbook. */
export const fluxPart = (l) => ({
    dim: l.dim, loss: l.loss, noise: l.noise, gauss: l.gauss,
    ...(l.spread === undefined ? {} : { spread: l.spread }),
    ...(l.lossPow === undefined ? {} : { lossPow: l.lossPow }),
    ...(l.noisePow === undefined ? {} : { noisePow: l.noisePow }),
});
/** The laws after the change: the base's arrival-side laws (time, medium, path, limit) with the epoch's flux side. */
export function postLaws(base, ep) {
    const { spread: _s, lossPow: _a, noisePow: _n, ...keep } = base;
    void _s;
    void _a;
    void _n;
    return { ...keep, ...ep.post };
}
/** Split a chord's segments at distance s: [0, s) and [s, end). */
export function splitSegments(segs, s) {
    const a = [], b = [];
    let at = 0;
    for (const g of segs) {
        const end = at + g.length;
        if (end <= s)
            a.push(g);
        else if (at >= s)
            b.push(g);
        else {
            a.push({ domain: g.domain, length: s - at });
            b.push({ domain: g.domain, length: end - s });
        }
        at = end;
    }
    return [a, b];
}
const walk = (laws, segs, wells, e0, fid0, absorbed, noiseBy) => {
    let e = e0, fid = fid0;
    for (const seg of segs) {
        if (seg.domain !== "root") {
            const after = e * transmit(laws, seg.length);
            absorbed[seg.domain] = (absorbed[seg.domain] ?? 0) + (e - after);
            e = after;
        }
        if (wells.has(seg.domain)) {
            const keep = retain(laws, seg.length);
            noiseBy[seg.domain] = (noiseBy[seg.domain] ?? 0) + fid * (1 - keep);
            fid *= keep;
        }
    }
    return { e, fid };
};
/**
 * Audit one pulse that crosses a law change: `rc` is how far its shell had travelled when the epoch struck.
 * rc >= r means it arrived before the change; rc <= 0 means it was launched after it (no join happens).
 */
export function auditEpoch(before, after, join, segments, wells, emitted, r, rc) {
    const single = (laws) => {
        const absorbed = {}, noiseBy = {};
        const { e, fid } = walk(laws, segments, wells, emitted, 1, absorbed, noiseBy);
        const absorbedTotal = emitted - e;
        const flux = fluxDensity(laws, emitted, r) * (emitted > 0 ? e / emitted : 0);
        const delivered = shellEnergy(laws, flux, r);
        const residual = delivered + absorbedTotal - emitted;
        const rel = emitted > 0 ? residual / emitted : 0;
        return {
            r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
            verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
            intensity: flux, fidelity: fid, noiseBy,
        };
    };
    if (!(rc > 0))
        return single(after);
    if (rc >= r)
        return single(before);
    const [segA, segB] = splitSegments(segments, rc);
    const absorbed = {}, noiseBy = {};
    const a = walk(before, segA, wells, emitted, 1, absorbed, noiseBy);
    // shell energy booked by the old regime at rc
    const fluxA = fluxDensity(before, emitted, rc) * (emitted > 0 ? a.e / emitted : 0);
    const shellA = shellEnergy(before, fluxA, rc);
    // the join
    const fluxB0 = join === "flux" ? fluxA : shellA / shellEnergy(after, 1, rc);
    const shellB0 = shellEnergy(after, fluxB0, rc);
    const b = walk(after, segB, wells, a.e, a.fid, absorbed, noiseBy);
    const survive = a.e > 0 ? b.e / a.e : 0;
    const flux = fluxB0 * (fluxDensity(after, 1, r) / fluxDensity(after, 1, rc)) * survive;
    const delivered = shellEnergy(after, flux, r);
    const absorbedTotal = emitted - b.e;
    const residual = delivered + absorbedTotal - emitted;
    const rel = emitted > 0 ? residual / emitted : 0;
    const jump = emitted > 0 ? (shellB0 - shellA) / emitted : 0;
    return {
        r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
        verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
        intensity: flux, fidelity: b.fid, noiseBy,
        epoch: { rc, join, before: shellA, after: shellB0, jump },
    };
}
/**
 * Audit one pulse whose chord crossed the change at the radii `cuts` (ascending, 0 < c < r). It starts in the new
 * regime if `startsNew`, and every cut switches regime (old <-> new) with the JOIN rule applied at that radius.
 * With one cut and startsNew = false this is exactly `auditEpoch`.
 */
export function auditCuts(before, after, join, startsNew, cuts, segments, wells, emitted, r) {
    const pts = cuts.filter((c) => c > 0 && c < r).sort((a, b) => a - b);
    let inNew = startsNew;
    const absorbed = {}, noiseBy = {};
    let e = emitted, fid = 1, s0 = 0, rest = segments;
    let laws = inNew ? after : before;
    let flux = fluxDensity(laws, emitted, 0);
    let jump = 0, first = null;
    const leg = (to) => {
        const [a, b] = splitSegments(rest, to - s0);
        const w = walk(laws, a, wells, e, fid, absorbed, noiseBy);
        const survive = e > 0 ? w.e / e : 0;
        flux = flux * (fluxDensity(laws, 1, to) / fluxDensity(laws, 1, s0)) * survive;
        e = w.e;
        fid = w.fid;
        rest = b;
        s0 = to;
    };
    for (const c of pts) {
        leg(c);
        const next = inNew ? before : after;
        const shellA = shellEnergy(laws, flux, c);
        const fluxNew = join === "flux" ? flux : shellA / shellEnergy(next, 1, c);
        const shellB = shellEnergy(next, fluxNew, c);
        jump += emitted > 0 ? (shellB - shellA) / emitted : 0;
        if (!first)
            first = { rc: c, before: shellA, after: shellB };
        flux = fluxNew;
        laws = next;
        inNew = !inNew;
    }
    leg(r);
    const delivered = shellEnergy(laws, flux, r);
    const absorbedTotal = emitted - e;
    const residual = delivered + absorbedTotal - emitted;
    const rel = emitted > 0 ? residual / emitted : 0;
    return {
        r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
        verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
        intensity: flux, fidelity: fid, noiseBy,
        ...(first ? { epoch: { rc: first.rc, join, before: first.before, after: first.after, jump, crossings: pts.length } } : {}),
    };
}
/**
 * Where a pulse's chord meets a finite front. `trace` is the pulse's (chord distance, root time) per march step; a chord
 * point at distance s changes at T + |p(s) - origin| / speed. The pulse is in the OLD regime at s while it gets there
 * first. Returns the crossing radii (linear between steps) and whether the pulse starts in the new regime.
 */
export function frontCuts(trace, from, to, T, f, 
/** the point at distance s, when the path is not the straight chord */
point) {
    const D = Math.hypot(...from.map((v, i) => v - (to[i] ?? 0)));
    if (trace.length === 0)
        return { cuts: [], startsNew: false };
    const dir = from.map((v, i) => ((to[i] ?? 0) - v) / (D || 1));
    const g = (s, t) => {
        let d2 = 0;
        const p = point?.(s);
        for (let i = 0; i < from.length; i++) {
            const o = i === 0 ? f.x : i === 1 ? f.y : 0, q = (p ? p[i] : from[i] + dir[i] * s) - o;
            d2 += q * q;
        }
        return t - (T + Math.sqrt(d2) / f.speed);
    };
    const cuts = [];
    let prev = g(trace[0][0], trace[0][1]);
    const startsNew = prev >= 0;
    for (let k = 1; k < trace.length; k++) {
        const cur = g(trace[k][0], trace[k][1]);
        if ((prev >= 0) !== (cur >= 0)) {
            const a = trace[k - 1][0], b = trace[k][0];
            cuts.push(a + ((b - a) * prev) / (prev - cur));
        }
        prev = cur;
    }
    return { cuts, startsNew };
}
/**
 * The join alone, with no path or absorption: a shell of radius rc carrying `emitted` energy under the old laws,
 * handed to the new ones. jump = relative energy created (+) or destroyed (-) at that instant. This is what the
 * Court sweeps: it depends only on the two lawbooks, the join rule and the radius.
 */
export function joinJump(before, after, join, rc, emitted = 100) {
    const fluxA = fluxDensity(before, emitted, rc);
    const shellA = shellEnergy(before, fluxA, rc);
    const fluxB0 = join === "flux" ? fluxA : shellA / shellEnergy(after, 1, rc);
    return (shellEnergy(after, fluxB0, rc) - shellA) / emitted;
}
export function validateEpoch(ep) {
    const e = [];
    const fin = (x) => typeof x === "number" && Number.isFinite(x);
    if (!ep || typeof ep !== "object")
        return ["bad epoch"];
    if (!fin(ep.t) || ep.t < EPOCH_TMIN || ep.t > EPOCH_TMAX)
        e.push(`epoch time must be in [${EPOCH_TMIN},${EPOCH_TMAX}]`);
    if (ep.join !== "flux" && ep.join !== "energy")
        e.push("epoch join must be flux|energy");
    if (!ep.post || typeof ep.post !== "object")
        return [...e, "epoch needs a post-change lawbook"];
    if (ep.front !== undefined) {
        const f = ep.front;
        if (!f || typeof f !== "object")
            e.push("bad epoch front");
        else {
            if (!fin(f.x) || !fin(f.y) || f.x < 0 || f.y < 0 || f.x > FRONT_COORD_MAX || f.y > FRONT_COORD_MAX)
                e.push(`epoch front origin must be inside [0,${FRONT_COORD_MAX}]`);
            if (!fin(f.speed) || f.speed < FRONT_SPEED_MIN || f.speed > FRONT_SPEED_MAX)
                e.push(`epoch front speed must be in [${FRONT_SPEED_MIN},${FRONT_SPEED_MAX}]`);
        }
    }
    return e;
}
/**
 * Audit one pulse through SEVERAL regimes in sequence. `regimes[0]` is the base lawbook, `regimes[i]` the laws after
 * change i, `joins[i]` the rule at the seam between regimes i and i+1. The pulse is born in regime `start` (the
 * number of changes already struck at its launch) and crosses `cuts` (ascending radii) one seam after another.
 * With two regimes this is exactly `auditCuts`: the generalisation changes nothing for a single epoch.
 */
export function auditRegimes(regimes, joins, start, cuts, segments, wells, emitted, r) {
    const pts = cuts.filter((c) => c > 0 && c < r).sort((a, b) => a - b);
    const absorbed = {}, noiseBy = {};
    let idx = start, e = emitted, fid = 1, s0 = 0, rest = segments;
    let laws = regimes[idx];
    let flux = fluxDensity(laws, emitted, 0);
    const seams = [];
    const leg = (to) => {
        const [a, b] = splitSegments(rest, to - s0);
        const w = walk(laws, a, wells, e, fid, absorbed, noiseBy);
        const survive = e > 0 ? w.e / e : 0;
        flux = flux * (fluxDensity(laws, 1, to) / fluxDensity(laws, 1, s0)) * survive;
        e = w.e;
        fid = w.fid;
        rest = b;
        s0 = to;
    };
    for (const c of pts) {
        if (idx + 1 >= regimes.length)
            break;
        leg(c);
        const next = regimes[idx + 1], join = joins[idx] ?? "flux";
        const shellA = shellEnergy(laws, flux, c);
        const fluxNew = join === "flux" ? flux : shellA / shellEnergy(next, 1, c);
        const shellB = shellEnergy(next, fluxNew, c);
        seams.push({ rc: c, join, jump: emitted > 0 ? (shellB - shellA) / emitted : 0, from: laws.dim, to: next.dim });
        flux = fluxNew;
        laws = next;
        idx++;
    }
    leg(r);
    const delivered = shellEnergy(laws, flux, r);
    const absorbedTotal = emitted - e;
    const residual = delivered + absorbedTotal - emitted;
    const rel = emitted > 0 ? residual / emitted : 0;
    const first = seams[0];
    return {
        r, emitted, delivered, absorbed, absorbedTotal, residual, relResidual: rel,
        verdict: Math.abs(rel) <= TOL ? "conserved" : rel > 0 ? "created" : "destroyed",
        intensity: flux, fidelity: fid, noiseBy,
        ...(first ? { epoch: {
                rc: first.rc, join: first.join, before: 0, after: 0, jump: seams.reduce((a, q) => a + q.jump, 0),
                ...(seams.length > 1 ? { crossings: seams.length } : {}), seams,
            } } : {}),
    };
}
/** The whole list of changes of a world, first one first: times strictly ascending (>= EPOCH_GAP apart), no front once there are several. */
export function validateEpochList(eps) {
    const e = [];
    if (eps.length > 1 + EPOCH_LATER_MAX)
        e.push(`too many law changes (at most ${1 + EPOCH_LATER_MAX})`);
    for (let i = 0; i < eps.length; i++) {
        const m = validateEpoch(eps[i]);
        e.push(...(eps.length > 1 ? m.map((x) => `change ${i + 1}: ${x}`) : m));
        if (m.length === 0 && eps.length > 1 && eps[i].front !== undefined)
            e.push(`change ${i + 1}: a front needs a single law change`);
        if (i > 0 && m.length === 0 && Number.isFinite(eps[i - 1]?.t) && !(eps[i].t >= eps[i - 1].t + EPOCH_GAP))
            e.push(`change ${i + 1}: must come at least ${EPOCH_GAP} s after change ${i}`);
    }
    return e;
}
