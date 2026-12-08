import { LIMIT_MAX } from "./laws.js";
export const ARRIVE_TMIN = 5;
export const ARRIVE_TMAX = 240;
const fin = (x) => typeof x === "number" && Number.isFinite(x);
/** Human-readable problems; empty array = valid. `base` (when known) lets us insist that something really changes. */
export function validateArrive(a, base) {
    if (!a || typeof a !== "object")
        return ["arrive: not an object"];
    const x = a;
    const e = [];
    if (!fin(x.t) || x.t < ARRIVE_TMIN || x.t > ARRIVE_TMAX)
        e.push(`arrive: t must be in [${ARRIVE_TMIN},${ARRIVE_TMAX}]`);
    if (x.until !== undefined && (!fin(x.until) || x.until < x.t + 1 || x.until > ARRIVE_TMAX))
        e.push(`arrive: until must be in [t+1,${ARRIVE_TMAX}]`);
    if (x.time !== undefined && x.time !== "local" && x.time !== "global")
        e.push("arrive: time must be local|global");
    if (x.medium !== undefined && x.medium !== "strata" && x.medium !== "uniform")
        e.push("arrive: medium must be strata|uniform");
    if (x.limit !== undefined && x.limit !== null && (!fin(x.limit) || x.limit <= 0 || x.limit > LIMIT_MAX))
        e.push(`arrive: limit must be null or in (0,${LIMIT_MAX}]`);
    if (x.time === undefined && x.medium === undefined && x.limit === undefined)
        e.push("arrive: nothing changes");
    else if (base && e.length === 0) {
        const same = (x.time === undefined || x.time === base.time) && (x.medium === undefined || x.medium === base.medium)
            && (x.limit === undefined || (x.limit === null ? base.limit === undefined : x.limit === base.limit));
        if (same)
            e.push("arrive: nothing changes");
    }
    return e;
}
/** The arrival-side laws before and after the change (limit undefined = none declared). */
export function arriveRegimes(base, a) {
    const before = { time: base.time, medium: base.medium, limit: base.limit };
    if (!a)
        return [before];
    return [before, {
            time: a.time ?? base.time, medium: a.medium ?? base.medium,
            limit: a.limit === undefined ? base.limit : a.limit === null ? undefined : a.limit,
        }];
}
/** The declared speed ceiling in force at root time t (undefined = none). */
export const limitAt = (base, a, t) => {
    const r = arriveRegimes(base, a);
    return a && t >= a.t && (a.until === undefined || t < a.until) ? r[1].limit : r[0].limit;
};
export const ARRIVE_LIMIT_STEPS = [1.5, 2, 4];
/** Short tag for a change, e.g. "TIME→GLOBAL · LIMIT ×2". */
export function arriveTag(a) {
    const p = [];
    if (a.time !== undefined)
        p.push(`TIME→${a.time.toUpperCase()}`);
    if (a.medium !== undefined)
        p.push(`MEDIUM→${a.medium.toUpperCase()}`);
    if (a.limit !== undefined)
        p.push(a.limit === null ? "LIMIT→OFF" : `LIMIT→×${a.limit}`);
    if (a.until !== undefined)
        p.push(`undone t${Math.round(a.until)}`);
    return p.join(" · ");
}
