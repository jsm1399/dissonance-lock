import { hashSeed } from "./rng.js";
export const SAVE_KEY = "dissonance-lock.save.v2";
export const emptySave = (levels) => ({
    tutorial: false,
    best: Array.from({ length: levels }, () => null),
    stars: Array.from({ length: levels }, () => 0),
    driftBest: 0,
    daily: { key: "", depth: 0 },
    trials: [],
    universe: "",
});
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
/** Tolerant parser: any malformed input yields a usable save. */
export function parseSave(raw, levels) {
    const out = emptySave(levels);
    if (!raw)
        return out;
    try {
        const j = JSON.parse(raw);
        if (!j || typeof j !== "object")
            return out;
        for (let i = 0; i < levels; i++) {
            out.best[i] = Array.isArray(j.best) ? num(j.best[i]) : null;
            out.stars[i] = Array.isArray(j.stars) ? Math.max(0, Math.min(3, num(j.stars[i]) ?? 0)) : 0;
        }
        out.tutorial = j.tutorial === true;
        out.driftBest = Math.max(0, num(j.driftBest) ?? 0);
        if (j.daily && typeof j.daily.key === "string") {
            out.daily = { key: j.daily.key, depth: Math.max(0, num(j.daily.depth) ?? 0) };
        }
        if (typeof j.universe === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.universe))
            out.universe = j.universe;
        if (Array.isArray(j.trials))
            out.trials = [...new Set(j.trials.filter((x) => typeof x === "string"))].slice(0, 64);
    }
    catch { /* corrupt save: start fresh */ }
    return out;
}
export const dailyKey = (d) => d.toISOString().slice(0, 10);
export const dailySeed = (key) => hashSeed("daily", key);
/** the Daily Universe's seed: dailySeed folded into the range the designer sweeps (0..1e6 plus attempts), distinct from Daily Drift's stream */
export const universeSeed = (key) => hashSeed("universe", key) % 1000000;
/** Plain-text result for sharing a Daily Universe: spoils nothing (no law values, no repair), only effort. */
export function universeShareText(key, laws, secs, edits, url) {
    const s = Math.max(0, Math.round(secs));
    const t = s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
    return `Dissonance-Lock · Daily Universe ${key}\nRepaired a ${laws}-law universe in ${t} · ${edits} edit${edits === 1 ? "" : "s"}\n${url}`;
}
/** Plain-text result for sharing a Drift run. */
export function shareText(label, cleared, url) {
    return `Dissonance-Lock · ${label}\nDepth ${cleared} cleared\n${url}`;
}
