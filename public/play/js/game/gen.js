import { StrataTree } from "../core/strata/index.js";
import { ROOT_SPEED } from "./levels.js";
import { beaconPos, isHidden, planeSite } from "./levels.js";
import { newGame, probeSpread, step } from "./state.js";
import { march } from "../core/strata/index.js";
import { hashSeed, rng } from "./rng.js";
const IDLE = { dx: 0, dy: 0, anchor: false };
/** Spread range (seconds) over a 9x9 probe grid, at several moments of a stationary run. */
export function calibrate(level, times = [30, 60]) {
    // neutral copy so the idle run can neither win nor lose
    const g = newGame({ ...level, gain: 0, decay: 0, lockRate: 0 });
    g.pos = [50, 50];
    let min = Infinity, max = 0;
    for (const t of times) {
        for (let i = 0; g.time < t && i < 100000; i++)
            step(g, IDLE);
        for (let x = 10; x <= 90; x += 10) {
            for (let y = 10; y <= 90; y += 10) {
                const s = probeSpread(g, [x, y]);
                min = Math.min(min, s);
                max = Math.max(max, s);
            }
        }
    }
    return { min, max };
}
/** First depth with a relay beacon (one repeater); from DEPTH_CHAIN the repeat is itself repeated (a chain of two). */
export const DEPTH_RELAY = 3;
export const DEPTH_CHAIN = 7;
/** A relay level must let the repeat beat its cause for at least this share of a 5x5 probe grid, or the relay is a decoration. */
export const MIN_REVERSAL = 0.06;
const SCORE_MARCH = { maxStep: 2 };
const QUICK_MARCH = { maxStep: 3 };
/** Every launch of beacon i up to root time `until`, computed analytically (no game run): free clocks, or relays of earlier launches. */
function launchesOf(level, tree, i, until, m = SCORE_MARCH) {
    const b = level.beacons[i];
    if (!b.relay) {
        const out = [];
        for (let k = 1; k < 10000; k++) {
            const local = b.phase + k * b.period, root = tree.toRootTime(b.domain, local);
            if (root > until)
                break;
            out.push({ local, root });
        }
        return out;
    }
    const src = level.beacons[b.relay.from];
    return launchesOf(level, tree, b.relay.from, until, m).map((c) => {
        const heard = march(tree, { domain: src.domain, pos: beaconPos(level, src) }, c.local, { domain: b.domain, pos: beaconPos(level, b) }, m).rootTime;
        const local = tree.toLocalTime(b.domain, heard) + b.relay.delay;
        return { local, root: tree.toRootTime(b.domain, local) };
    }).filter((l) => l.root <= until);
}
/**
 * Share of (probe position, pulse pair) combinations in which a relay's repeat is heard before the pulse that caused it
 * (by more than the level's margin): 5x5 probe grid, up to 4 pairs per relay with the repeat launched between 15 s and 62 s.
 * Analytic and cheap (a few hundred marches). `quick` is a coarser estimate (one pair per relay, 3x3 grid) used to rank candidates.
 * Deterministic; 0 when the level has no relay.
 */
export function reversalShare(level, quick = false) {
    if (!level.beacons.some((b) => b.relay))
        return 0;
    const tree = level.build();
    const until = 62;
    const m = quick ? QUICK_MARCH : SCORE_MARCH;
    const grid = quick ? [20, 50, 80] : [10, 30, 50, 70, 90];
    const arrive = (i, l, at) => {
        const b = level.beacons[i];
        return march(tree, { domain: b.domain, pos: beaconPos(level, b) }, l.local, { domain: "root", pos: planeSite(level, at) }, m).rootTime;
    };
    let bad = 0, total = 0;
    level.beacons.forEach((r, ri) => {
        if (!r.relay)
            return;
        const cause = launchesOf(level, tree, r.relay.from, until, m), effect = launchesOf(level, tree, ri, until, m);
        const idx = [];
        for (let j = 0; j < Math.min(cause.length, effect.length); j++)
            if (effect[j].root >= 15)
                idx.push(j);
        const pick = quick ? (idx.length ? [idx[Math.floor(idx.length / 2)]] : []) : idx.length <= 4 ? idx : [0, 1, 2, 3].map((q) => idx[Math.floor((q * (idx.length - 1)) / 3)]);
        for (const j of pick) {
            for (const x of grid) {
                for (const y of grid) {
                    total++;
                    if (arrive(ri, effect[j], [x, y]) + level.margin < arrive(r.relay.from, cause[j], [x, y]))
                        bad++;
                }
            }
        }
    });
    return total === 0 ? 0 : bad / total;
}
const withRelay = (base, i, from, delay) => ({ ...base, beacons: base.beacons.map((b, k) => (k === i ? { ...b, relay: { from, delay } } : b)) });
function candidate(seed, depth, attempt) {
    const r = rng(hashSeed(seed, depth, attempt));
    const U = (a, b) => a + (b - a) * r();
    const doms = [];
    const placed = [];
    const free = (c, rad) => placed.every((p) => Math.hypot(p.c[0] - c[0], p.c[1] - c[1]) > p.r + rad + 3);
    const place = (rad) => {
        for (let k = 0; k < 60; k++) {
            const c = [U(rad + 4, 96 - rad), U(rad + 4, 96 - rad)];
            if (free(c, rad)) {
                placed.push({ c, r: rad });
                return c;
            }
        }
        return null;
    };
    const wells = depth >= 6 ? 2 : 1;
    for (let i = 0; i < wells; i++) {
        const rad = U(12, 18), c = place(rad);
        if (c)
            doms.push({ id: `well${i}`, parent: "root", origin: c, scale: 1, extent: rad, echoSpeed: ROOT_SPEED, rate: 1, shearMin: U(0.12, 0.3), changes: [] });
    }
    let fast = null;
    if (depth >= 2) {
        const rad = U(14, 22), c = place(rad);
        if (c) {
            const changes = [[U(18, 35), U(1, 4)]];
            if (depth >= 4)
                changes.push([U(45, 70), U(1, 4.5)]);
            fast = { id: "fast", parent: "root", origin: c, scale: 1, extent: rad, echoSpeed: ROOT_SPEED, rate: U(2, 3.5), changes };
            doms.push(fast);
        }
    }
    let micro = null;
    if (depth >= 4 && fast) {
        const ang = U(0, Math.PI * 2), d = U(0.1, 0.5) * fast.extent;
        micro = {
            id: "micro", parent: "fast", origin: [Math.cos(ang) * d, Math.sin(ang) * d], scale: 10, extent: U(3, 5),
            echoSpeed: ROOT_SPEED * 10, rate: U(1.5, 3), changes: [[U(40, 60), U(1, 3)]],
        };
        doms.push(micro);
    }
    // from depth 5 the world gains a hidden axis; some root beacons hover off the plane.
    // from depth 9 it gains a second one (4D): beacons may hide along w as well
    const bulk = depth >= 5, bulk2 = depth >= 9;
    const dim = bulk2 ? 4 : bulk ? 3 : 2;
    const build = () => {
        const t = new StrataTree(dim, ROOT_SPEED);
        for (const d of doms) {
            const radLocal = d.extent * d.scale;
            t.add({
                id: d.id, parent: d.parent, origin: [d.origin[0], d.origin[1], ...Array.from({ length: dim - 2 }, () => 0)], scale: d.scale, extent: d.extent, echoSpeed: d.echoSpeed,
                rate: d.rate,
                shear: d.shearMin === undefined ? undefined
                    : (p) => d.shearMin + (1 - d.shearMin) * Math.min(1, Math.hypot(...p) / radLocal),
            });
        }
        for (const d of doms)
            for (const [tm, rt] of d.changes)
                t.setRate(d.id, tm, rt);
        return t;
    };
    // beacons: a spread of root beacons plus some living inside domains
    const n = Math.min(6, 3 + Math.floor(depth / 2));
    const beacons = [];
    const rootPts = [];
    const inDom = doms.filter((d) => d.id !== "micro" || depth >= 4);
    for (let i = 0; i < n; i++) {
        const hue = Math.round((i * 360) / n + 190) % 360;
        const rootPeriod = U(3, 5.5);
        const host = i % 2 === 1 && inDom.length ? inDom[Math.floor(r() * inDom.length)] : null;
        if (host) {
            const ang = U(0, Math.PI * 2), rad = U(0.15, 0.65) * host.extent * host.scale;
            const parentRate = host.id === "micro" && fast ? fast.rate : 1;
            const period = rootPeriod * host.rate * parentRate;
            beacons.push({
                name: String.fromCharCode(65 + i), domain: host.id, pos: [Math.cos(ang) * rad, Math.sin(ang) * rad],
                period, phase: U(0, period), hue,
            });
        }
        else {
            let p = [U(8, 92), U(8, 92)];
            for (let k = 0; k < 40 && !rootPts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 22); k++)
                p = [U(8, 92), U(8, 92)];
            rootPts.push(p);
            const phase = U(0, rootPeriod);
            const z = bulk && i % 3 === 2 ? Math.round(U(8, 28)) : undefined;
            // second axis: beacons 2 (with its z) and 4 also hide along w, on either side of the slice
            const w = bulk2 && i % 3 !== 0 ? Math.round(U(8, 28)) * (r() < 0.5 ? -1 : 1) : undefined;
            beacons.push({ name: String.fromCharCode(65 + i), domain: "root", pos: p, period: rootPeriod, phase, hue, ...(z === undefined ? {} : { z }), ...(w === undefined ? {} : { w }) });
        }
    }
    const gain = 20 + Math.min(8, depth);
    const decay = 6;
    let lvl = {
        id: 100 + depth, tag: `D${depth}`, name: `Drift ${depth}`, blurb: `seed ${seed}`,
        build, beacons, start: [50, 50], ...(bulk ? { bulk: true } : {}), ...(bulk2 ? { bulk2: true } : {}),
        gain, decay, spreadCap: 10, lockRate: 2.6 + Math.min(0.6, depth * 0.05),
        bandLo: 20, bandHi: 75, window: 12, margin: 0.25,
    };
    // causal chains (relays): the draws come AFTER everything above, so levels below DEPTH_RELAY are unchanged.
    // Pairs are scored by how often the repeat really beats its cause (a well on the chord of the call), best of a few draws.
    if (depth >= DEPTH_RELAY) {
        const ok = beacons.map((_, i) => i).filter((i) => !isHidden(beacons[i]));
        const pairs = [];
        for (const a of ok)
            for (const b of ok)
                if (a !== b)
                    pairs.push([a, b]);
        const draws = [];
        for (let k = 0; k < 8 && pairs.length > 0; k++)
            draws.push(pairs.splice(Math.floor(r() * pairs.length), 1)[0]);
        let best = null, bs = -1;
        for (const [from, to] of draws) {
            const cand = withRelay(lvl, to, from, U(0.5, 2));
            const sc = reversalShare(cand, true);
            if (sc > bs) {
                bs = sc;
                best = cand;
            }
        }
        if (best) {
            lvl = best;
            if (depth >= DEPTH_CHAIN) {
                const first = best.beacons.findIndex((b) => b.relay);
                const rest = ok.filter((i) => i !== first && !best.beacons[i].relay && i !== best.beacons[first].relay.from);
                let bestChain = null, cs = -1;
                for (let k = 0; k < 4 && rest.length > 0; k++) {
                    const to = rest.splice(Math.floor(r() * rest.length), 1)[0];
                    const cand = withRelay(best, to, first, U(0.5, 2));
                    const sc = reversalShare(cand, true);
                    if (sc > cs) {
                        cs = sc;
                        bestChain = cand;
                    }
                }
                if (bestChain)
                    lvl = bestChain;
            }
        }
    }
    return lvl;
}
/** Diagnostics of the last generateLevel call (sweeps and tests): candidates tried, and whether none passed (fallback used). */
export const genStats = { attempts: 0, fallback: false, calFails: 0, revFails: 0 };
/** Deterministic, calibrated, contour-guaranteed level for (seed, depth). */
export function generateLevel(seed, depth) {
    let fallback = null;
    genStats.attempts = 0;
    genStats.calFails = 0;
    genStats.revFails = 0;
    genStats.fallback = false;
    for (let attempt = 0; attempt < 24; attempt++) {
        genStats.attempts++;
        const lvl = candidate(seed, depth, attempt);
        const pS = lvl.decay / lvl.gain;
        const { min, max } = calibrate(lvl);
        const cap = Math.max(4, Math.max(min, 0.3) / (0.6 * pS));
        lvl.spreadCap = Math.round(cap * 10) / 10;
        fallback = lvl;
        if (!(max / lvl.spreadCap >= pS + 0.22)) {
            genStats.calFails++;
            continue;
        }
        if (lvl.beacons.some((b) => b.relay) && reversalShare(lvl) < MIN_REVERSAL) {
            genStats.revFails++;
            continue;
        }
        return lvl;
    }
    genStats.fallback = true;
    return fallback;
}
