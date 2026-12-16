import { packJson, parseWorld, roundWorld, unpackJson } from "./world.js";
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
function diffRows(a, b) {
    const byId = new Map(a.map((r) => [r.id, r]));
    const set = {};
    for (const r of b)
        if (!byId.has(r.id) || !same(byId.get(r.id), r))
            set[r.id] = r;
    const ids = same(a.map((r) => r.id), b.map((r) => r.id)) ? undefined : b.map((r) => r.id);
    if (!ids && Object.keys(set).length === 0)
        return undefined;
    return { ...(ids ? { ids } : {}), ...(Object.keys(set).length > 0 ? { set } : {}) };
}
function applyRows(a, p) {
    if (!p)
        return a.map((r) => ({ ...r }));
    const byId = new Map(a.map((r) => [r.id, r]));
    const ids = p.ids ?? a.map((r) => r.id);
    return ids.map((id) => {
        const r = p.set?.[id] ?? byId.get(id);
        if (!r || typeof r !== "object")
            throw new Error(`missing row ${id}`);
        return { ...r, id };
    });
}
/** What B changes in A, by top-level field; domains and emitters by id. */
export function deltaOf(a, b) {
    const A = a, B = b;
    const top = {};
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
        if (k === "domains" || k === "emitters")
            continue;
        if (!same(A[k], B[k]))
            top[k] = B[k] === undefined ? null : B[k];
    }
    const domains = diffRows(a.domains, b.domains);
    const emitters = diffRows(a.emitters, b.emitters);
    return { ...(Object.keys(top).length > 0 ? { top } : {}), ...(domains ? { domains } : {}), ...(emitters ? { emitters } : {}) };
}
/** B from A and a delta (untrusted: the result is parsed strictly by the caller). */
export function applyDelta(a, d) {
    const out = JSON.parse(JSON.stringify(a));
    for (const [k, v] of Object.entries(d.top ?? {})) {
        if (v === null)
            delete out[k];
        else
            out[k] = v;
    }
    out.domains = applyRows(a.domains, d.domains);
    out.emitters = applyRows(a.emitters, d.emitters);
    return out;
}
const num = (x, dflt = 0) => (typeof x === "number" && Number.isFinite(x) ? x : dflt);
const r2 = (x) => Math.round(x * 1000) / 1000;
export function encodeAB(ab) {
    const a = roundWorld(ab.a), b = roundWorld(ab.b);
    const out = {
        a, d: deltaOf(a, b), p: [r2(ab.probe[0]), r2(ab.probe[1])],
        ...(ab.editing === "A" ? { e: 0 } : {}),
        ...(ab.z !== 0 ? { z: r2(ab.z) } : {}), ...(ab.w !== 0 ? { w: r2(ab.w) } : {}),
        ...(ab.focus ? { f: ab.focus } : {}),
    };
    return packJson(out);
}
/** null on anything malformed: both worlds must parse and validate on their own. */
export function decodeAB(s) {
    try {
        const j = unpackJson(s);
        if (!j || typeof j !== "object" || !j.a || typeof j.a !== "object")
            return null;
        const a = parseWorld(j.a);
        if (!a)
            return null;
        const d = (j.d && typeof j.d === "object" ? j.d : {});
        const b = parseWorld(applyDelta(a, d));
        if (!b)
            return null;
        const p = Array.isArray(j.p) ? j.p : [];
        return {
            a, b, editing: j.e === 0 ? "A" : "B",
            probe: [num(p[0], 50), num(p[1], 50)], z: num(j.z), w: num(j.w),
            focus: typeof j.f === "string" && j.f.length > 0 && j.f.length <= 40 ? j.f : null,
        };
    }
    catch {
        return null;
    }
}
