import { LIMIT_MAX } from "./laws.js";
export const ARRIVE_FRONT_MIN = 0.1;
export const ARRIVE_FRONT_MAX = 1000;
export const ARRIVE_FRONT_BOX = 100;
/** Delay (root time) before the front of `a` reaches point p: distance from the origin (hidden coordinates count) over its speed. 0 without a front. */
export function frontShift(a, p) {
    const f = a.front;
    if (!f)
        return 0;
    let s = 0;
    for (let i = 0; i < p.length; i++) {
        const d = p[i] - (i === 0 ? f.x : i === 1 ? f.y : 0);
        s += d * d;
    }
    return Math.sqrt(s) / f.speed;
}
/** The edit list as one point p lives it: every time (strike and undo) pushed back by the front's delay, the front dropped. No fronts = the list itself. */
export function arriveAtPoint(edits, p) {
    if (!edits.some((a) => a.front))
        return edits;
    return edits.map((a) => {
        if (!a.front)
            return a;
        const sh = frontShift(a, p), { front: _f, ...rest } = a;
        return { ...rest, t: a.t + sh, ...(a.until === undefined ? {} : { until: a.until + sh }) };
    });
}
/** The declared ceiling in force at point p at root time t (the front, if any, reaches p late). */
export const limitAtPoint = (base, edits, p, t) => limitAt(base, arriveAtPoint(edits, p), t);
/** The largest front delay over the plane [0,100]^2 (its farthest corner): from this moment every point has changed. */
export function frontReach(a) {
    const f = a.front;
    if (!f)
        return 0;
    return Math.max(...[[0, 0], [ARRIVE_FRONT_BOX, 0], [0, ARRIVE_FRONT_BOX], [ARRIVE_FRONT_BOX, ARRIVE_FRONT_BOX]].map((c) => frontShift(a, c)));
}
export const ARRIVE_TMIN = 5;
export const ARRIVE_TMAX = 240;
const fin = (x) => typeof x === "number" && Number.isFinite(x);
/** Several edits: they strike in time order, each undone (if at all) before the next strikes, at least ARRIVE_GAP apart. */
export const ARRIVE_MAX = 4;
export const ARRIVE_GAP = 1;
export const ARRIVE_NAMES = ["ALPHA", "BETA", "GAMMA", "DELTA"];
const NAME_RE = /^[A-Z][A-Z0-9-]{0,9}$/;
export const baseRegime = (base) => ({ time: base.time, medium: base.medium, limit: base.limit });
/** Edits are absolute: each names the value a knob takes from t on; knobs it does not name carry over from the regime in force. */
export const applyEdit = (r, a) => ({
    time: a.time ?? r.time, medium: a.medium ?? r.medium,
    limit: a.limit === undefined ? r.limit : a.limit === null ? undefined : a.limit,
});
/** A single def, a list, or nothing -> a list. */
export const arriveList = (a) => (a === undefined ? [] : Array.isArray(a) ? a : [a]);
/** True when `a` changes nothing relative to the regime `r` it strikes on. */
export const changesNothing = (a, r) => (a.time === undefined || a.time === r.time) && (a.medium === undefined || a.medium === r.medium)
    && (a.limit === undefined || (a.limit === null ? r.limit === undefined : a.limit === r.limit));
function checkArrive(a, r, p) {
    if (!a || typeof a !== "object")
        return [`${p}: not an object`];
    const x = a;
    const e = [];
    if (!fin(x.t) || x.t < ARRIVE_TMIN || x.t > ARRIVE_TMAX)
        e.push(`${p}: t must be in [${ARRIVE_TMIN},${ARRIVE_TMAX}]`);
    if (x.until !== undefined && (!fin(x.until) || x.until < x.t + 1 || x.until > ARRIVE_TMAX))
        e.push(`${p}: until must be in [t+1,${ARRIVE_TMAX}]`);
    if (x.time !== undefined && x.time !== "local" && x.time !== "global")
        e.push(`${p}: time must be local|global`);
    if (x.medium !== undefined && x.medium !== "strata" && x.medium !== "uniform")
        e.push(`${p}: medium must be strata|uniform`);
    if (x.limit !== undefined && x.limit !== null && (!fin(x.limit) || x.limit <= 0 || x.limit > LIMIT_MAX))
        e.push(`${p}: limit must be null or in (0,${LIMIT_MAX}]`);
    if (x.front !== undefined) {
        const f = x.front;
        if (!f || typeof f !== "object" || !fin(f.x) || !fin(f.y) || f.x < 0 || f.x > ARRIVE_FRONT_BOX || f.y < 0 || f.y > ARRIVE_FRONT_BOX
            || !fin(f.speed) || f.speed < ARRIVE_FRONT_MIN || f.speed > ARRIVE_FRONT_MAX)
            e.push(`${p}: front needs an origin in [0,${ARRIVE_FRONT_BOX}] and a speed in [${ARRIVE_FRONT_MIN},${ARRIVE_FRONT_MAX}]`);
    }
    if (x.name !== undefined && (typeof x.name !== "string" || !NAME_RE.test(x.name)))
        e.push(`${p}: name must be 1-10 capitals, digits or -`);
    if (x.time === undefined && x.medium === undefined && x.limit === undefined)
        e.push(`${p}: nothing changes`);
    else if (r && e.length === 0 && changesNothing(x, r))
        e.push(`${p}: nothing changes`);
    return e;
}
/** Human-readable problems; empty array = valid. `base` (when known) lets us insist that something really changes. */
export function validateArrive(a, base) {
    return checkArrive(a, base ? baseRegime(base) : undefined, "arrive");
}
/** A whole edit list: each edit valid and really changing the regime it strikes on, in time order, no overlaps, unique names. */
export function validateArrives(list, base) {
    if (!Array.isArray(list))
        return ["arrive: not a list"];
    if (list.length > ARRIVE_MAX)
        return [`arrive: at most ${ARRIVE_MAX} changes`];
    // a front is a claim about ONE change: with several edits the regimes at a point could strike in a different order than at another
    if (list.length > 1 && list.some((a) => a && typeof a === "object" && a.front !== undefined))
        return ["arrive: a front stands alone (one change)"];
    const errs = [], names = new Set();
    let reg = base ? baseRegime(base) : undefined, end = -Infinity;
    list.forEach((a, i) => {
        const e = checkArrive(a, reg, i === 0 ? "arrive" : `arrive ${i + 1}`);
        errs.push(...e);
        if (e.length > 0) {
            reg = undefined;
            return;
        }
        const x = a;
        if (x.t < end + ARRIVE_GAP)
            errs.push(`arrive ${i + 1}: must strike at least ${ARRIVE_GAP}s after the previous change ends`);
        if (x.name !== undefined) {
            if (names.has(x.name))
                errs.push(`arrive ${i + 1}: duplicate name ${x.name}`);
            names.add(x.name);
        }
        end = x.until ?? x.t;
        if (reg)
            reg = x.until === undefined ? applyEdit(reg, x) : reg;
    });
    return errs;
}
/** The arrival-side laws before and after the change (limit undefined = none declared). */
export function arriveRegimes(base, a) {
    const before = baseRegime(base);
    if (!a)
        return [before];
    return [before, applyEdit(before, a)];
}
/** The timeline of regimes the edits make (edits must be valid: in order, undone before the next strikes). Right-continuous: a change owns its own instant. */
export function arriveSpans(base, edits) {
    const spans = [{ from: 0, to: Infinity, regime: baseRegime(base), edit: -1, kind: "pre" }];
    let cur = spans[0].regime;
    edits.forEach((a, i) => {
        const prev = cur;
        spans[spans.length - 1].to = a.t;
        cur = applyEdit(prev, a);
        spans.push({ from: a.t, to: Infinity, regime: cur, edit: i, kind: "in" });
        if (a.until !== undefined) {
            spans[spans.length - 1].to = a.until;
            cur = prev;
            spans.push({ from: a.until, to: Infinity, regime: prev, edit: i, kind: "undone" });
        }
    });
    return spans;
}
/** The regime in force at root time t. */
export function regimeAt(base, edits, t) {
    const spans = arriveSpans(base, edits);
    for (let k = spans.length - 1; k >= 0; k--)
        if (t >= spans[k].from)
            return spans[k].regime;
    return spans[0].regime;
}
/** The declared speed ceiling in force at root time t (undefined = none). Accepts one edit, a list, or none. */
export const limitAt = (base, a, t) => regimeAt(base, arriveList(a), t).limit;
/** Every root time at which some regime strikes or is undone, ascending. */
export const arriveBoundaries = (edits) => edits.flatMap((a) => (a.until === undefined ? [a.t] : [a.t, a.until])).sort((x, y) => x - y);
/** How an edit is named in era tags and notes: its designation, or plain ARRIVE while it is the only, unnamed one. */
export const arriveLabel = (a) => a.name ?? "ARRIVE";
/**
 * Era of a signal pair that lived from root time l0 (the cause was launched) to l1 (the last of the two was heard):
 * across-X when edit X strikes or is undone inside that window (the first such boundary), otherwise pre-X (before the first
 * edit X), post-X (in the regime edit X made) or undone-X (after X was undone). Empty string = no edits.
 */
export function arriveEra(base, edits, l0, l1) {
    if (edits.length === 0)
        return "";
    const spans = arriveSpans(base, edits);
    for (const sp of spans)
        if (sp.kind !== "pre" && sp.from > l0 && sp.from <= l1)
            return `across-${arriveLabel(edits[sp.edit])}`;
    let at = spans[0];
    for (const sp of spans)
        if (l0 >= sp.from)
            at = sp;
    if (at.kind === "pre")
        return `pre-${arriveLabel(edits[0])}`;
    return `${at.kind === "in" ? "post" : "undone"}-${arriveLabel(edits[at.edit])}`;
}
export const ARRIVE_LIMIT_STEPS = [1.5, 2, 4];
/** Short tag for a change, e.g. "TIME→GLOBAL · LIMIT ×2". */
export function arriveTag(a, root) {
    const p = [];
    if (a.time !== undefined)
        p.push(`TIME→${a.time.toUpperCase()}`);
    if (a.medium !== undefined)
        p.push(`MEDIUM→${a.medium.toUpperCase()}`);
    if (a.limit !== undefined)
        p.push(a.limit === null ? "LIMIT→OFF" : `LIMIT→×${a.limit}`);
    if (a.until !== undefined)
        p.push(`undone t${Math.round(a.until)}`);
    if (a.front && root !== undefined)
        p.push(`front ×${+(a.front.speed / root).toFixed(2)} from (${Math.round(a.front.x)},${Math.round(a.front.y)})`);
    return p.join(" · ");
}
/** The Court's one-line note about the edits (one unnamed edit keeps the v1.56 wording). */
export function arriveNote(edits, root) {
    if (edits.length === 0)
        return "";
    if (edits.length === 1 && edits[0].name === undefined)
        return ` · ARRIVE t${Math.round(edits[0].t)} ${arriveTag(edits[0], root)}`;
    return ` · ARRIVE ${edits.map((e) => `${e.name ? `${e.name} ` : ""}t${Math.round(e.t)} ${arriveTag(e, root)}`).join(" · ")}`;
}
