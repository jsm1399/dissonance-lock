import { circle } from "./horizon.js";
import { openApproach } from "./approach.js";
import { wrapLines } from "./wrap.js";
import { court, courtHeader, PRINCIPLES } from "./court.js";
import { auditLine, echoLine, lawsLine } from "./lines.js";
import { contour, coveredAt, pointAlong, sliceWavefront, wavefront } from "../core/strata/index.js";
import { FONT, hsl, text } from "../game/render.js";
import { DIM_MAX, DIM_MIN, LAWFUL, LOSS_STEPS, NOISE_STEPS, SPREAD_STEPS, ARRIVE_MAX, arriveTag, isLawful } from "../core/laws/index.js";
import { LAW_KEYS, SIZE, DEPTH_MAX, setArrive, addArrive, cycleArriveFront, moveArriveFront, arriveIndex, regimeBefore, clearArrive, cycleArrive, toggleRevert, setEpoch, clearEpoch, addEpoch, epochIndex, cycleEpoch, EPOCH_KNOBS, cycleFront, stepFront, moveFront, SPEEDS, TMAX, causalOrder, addDomain, addEmitter, addFeedback, addRelay, adjust, adjustFeedback, clearCuts, clearDrifts, emitterPos, lawFit, triangulate, travel, cycleTravel, traveling, dopplerOf, moveSpeed, parkTime, triSites, feedbackAudit, feedbackOf, hasFeedback, hasZeta, isEcho, removeFeedback, setDepth, slide, cycleSlide, sliding, toggleZeta, zetaFix, cycleBulk, probeSite, toggleCut, auditEmitter, computeHeat, cycleLaw, driftRate, emissionsUpTo, fieldOf, hitTest, isBent, metrics, orderAt, orderAtPos, findHaven, HAVEN_SPAN, moveSel, newLab, perceived, pumpFields, removeSel, resetLaws, } from "./lab.js";
import { FORK_N, FORK_STEPS, forkLab, sameReality, swapFork, tellAt, tellLine } from "./fork.js";
import { causeText, changeText, orderLines, otherChanges, proofText, solveEffects } from "./effects.js";
import { apparentDepth } from "./bulk.js";
import { causalCone, spacetime } from "./spacetime.js";
import { planesOf, rangeOf, setProbeOn, sliceOf } from "./slice.js";
import { arrivesOf, defaultWorld, epochsOf, hiddenAxes, lawsOf, timelineOf } from "./world.js";
import { judgeTrial, POW_CHOICES, TRIALS, aftermathStart, coldStart, designOf, freeStart, hushedStart, longStart } from "./trials.js";
import { GOAL_KINDS, asTrial, canFree, forge, goalProblems, goalTitle, judge, keepOf, placeProbe, probeOf } from "./forge.js";
import { shelf } from "./shelf.js";
import { createSunBench } from "./sun.js";
import { nextLaw } from "./lab.js";
const TOOLS = [
    { id: "select", label: "SELECT" }, { id: "fast", label: "FAST" }, { id: "well", label: "WELL" },
    { id: "micro", label: "MICRO" }, { id: "emit", label: "EMIT" }, { id: "relay", label: "RELAY" }, { id: "loop", label: "LOOP" }, { id: "erase", label: "ERASE" },
];
const BOT_H = 240;
const LAW_HOTKEY = { t: "time", m: "medium", d: "dim", x: "loss", n: "noise", g: "gauss", "/": "spread", "'": "lossPow", ";": "limit", "\\": "noisePow", p: "path" };
const LAW_TITLE = { time: "TIME", medium: "MEDIUM", dim: "DIM", loss: "LOSS", noise: "NOISE", gauss: "GAUSS", spread: "SPREAD", lossPow: "ABSORB", limit: "LIMIT", noisePow: "FADE", path: "PATH" };
const lawValue = (k, L) => (k === "dim" ? String(L.dim) : k === "spread" ? (L.spread === undefined ? "AUTO" : String(L.spread)) : k === "lossPow" ? (L.lossPow === undefined ? "LINEAR" : String(L.lossPow)) : k === "limit" ? (L.limit === undefined ? "OFF" : `×${L.limit}`) : k === "noisePow" ? (L.noisePow === undefined ? "LINEAR" : String(L.noisePow)) : String(L[k]).toUpperCase());
const lawLabel = (k, L) => `${LAW_TITLE[k]}·${lawValue(k, L)}`;
const lawIsDefault = (k, L) => L[k] === LAWFUL[k];
const probeSiteOf = (l) => [...probeSite(l)];
export function createObservatory(hooks) {
    let lab = null;
    let geo = { st: { x: 0, y: 0, w: 0, h: 0 }, w: 0, h: 0, x0: 0, y0: 0, s: 1, tbH: 48, botTop: 0, trackX0: 0, trackX1: 0, trackY: 0 };
    let btns = [];
    let drag = null;
    let scrubbing = false;
    let toast = null;
    let lastRev = -1;
    let strip = { lab: null, key: "", v: [] };
    let view = "map";
    /** the Court overlay replaces the instrument rows (never in a hidden-law trial: it would read out the laws) */
    let courtOpen = false;
    /** slice view: which pair of axes is shown, and whether the probe is being dragged in it */
    let planeIdx = 0;
    let sliceDrag = false;
    const planes = (l) => planesOf(2 + hiddenAxes(l.spec));
    const planeOf = (l) => { const ps = planes(l); return ps[planeIdx % ps.length]; };
    /** LOOP tool: emitter whose pulses the next click will tap */
    let loopFrom = null;
    /** narrow screens show one toolbar group at a time */
    let tbGroup = "build";
    /** rail layout: the workflow step whose tools are showing */
    let stage = "build";
    /** Calibration Trial in progress: the goal must hold for HOLD seconds */
    let trial = null;
    let attempt = 0;
    /** a pinned seed (Daily Universe): every attempt, RESET included, draws the same universe */
    let pinSeed = null;
    /** a Forge-authored trial being played (idx -1), else null */
    let custom = null;
    /** which Shelf entry the custom trial is (null = a shared link or a built-in trial) */
    let shelfIdx = null;
    /** FORK (sandbox): the pinned other reality, and which letter the world being edited carries */
    let fork = null;
    let forks = 0;
    /** first-tell time per map cell (Infinity = not by the horizon), filled a few cells per frame */
    const fm = [];
    let fmKey = "", fmNext = 0;
    let ftell = null;
    function dropFork() { fork = null; ftell = null; fmKey = ""; led = null; job = null; ledSel = null; ledStart = 0; ledHits = []; ledPair = false; pairStop = null; }
    /** EFFECTS LEDGER: the solved comparison, the job solving the next one, the source in focus and the panel's rows */
    let led = null;
    let job = null;
    let ledSel = null;
    let ledStart = 0, ledJump = false;
    /** the flipped pair of the ORDER line is on the map, and the time its replay pauses at */
    let ledPair = false, pairStop = null;
    /** order details stay folded until asked */
    let ledMore = false;
    const sunBench = createSunBench();
    let circling = null;
    let ledHits = [];
    /** Where the news of the change has arrived by now, and what the probe itself can tell. */
    function drawFork(c, l) {
        if (!fork || trial || (ledPair && geo.led && led?.value.order.pair))
            return; // the pair has the map to itself
        const { x0, y0, s } = geo, side = SIZE * s, panel = !!geo.led;
        const line = (str, row, color) => { if (!panel)
            text(c, str, x0 + 6, y0 + side - 24 + row * 14, 11, color, "left", "700", side - 12); };
        const back = () => { if (panel)
            return; c.fillStyle = "rgba(5,7,11,0.85)"; c.fillRect(x0 + 1, y0 + side - 33, side - 2, 32); };
        if (isBent(l) || isBent(fork.other)) {
            back();
            line("FORK map needs straight paths", 0, "#ffb454");
            return;
        }
        if (sameReality(fork.other, l)) {
            back();
            line(`FORK · A = B · change the world and watch the news travel`, 0, "#c9a6ff");
            return;
        }
        const hidden = `${l.probeZ},${l.probeW}`;
        const horizon = FORK_STEPS.find((h) => h >= l.t) ?? TMAX;
        const key = `${l.rev}|${fork.id}|${horizon}|${hidden}`, cell = SIZE / FORK_N, cells = FORK_N * FORK_N, t0 = performance.now();
        if (key !== fmKey) {
            fmKey = key;
            fmNext = 0;
            fm.length = 0;
        }
        while (fmNext < cells) {
            const p = [(fmNext % FORK_N + 0.5) * cell, (Math.floor(fmNext / FORK_N) + 0.5) * cell];
            fm[fmNext++] = tellAt(fork.other, l, p, horizon)?.t ?? Infinity;
            if (performance.now() - t0 >= 8)
                break;
        }
        fm.forEach((t, i) => {
            if (t > l.t)
                return;
            c.fillStyle = l.t - t < 3 ? (panel ? "rgba(255,210,120,0.3)" : "rgba(255,210,120,0.45)") : panel ? "rgba(170,110,255,0.13)" : "rgba(170,110,255,0.28)";
            c.fillRect(x0 + (i % FORK_N) * cell * s, y0 + Math.floor(i / FORK_N) * cell * s, cell * s + 0.5, cell * s + 0.5);
        });
        const tkey = `${l.rev}|${fork.id}|${l.probe.join(",")}|${hidden}`;
        if (!panel && ftell?.key !== tkey)
            ftell = { key: tkey, value: tellAt(fork.other, l) };
        back();
        line(`FORK · editing ${fork.editing} · shaded: already knows${fmNext < cells ? ` · mapping ${Math.floor((100 * fmNext) / cells)}%` : ""}`, 0, "#c9a6ff");
        if (!panel && ftell)
            line(tellLine(ftell.value, l.t, fork.editing === "A"), 1, ftell.value && ftell.value.t <= l.t ? "#ffd278" : "#e8f1ff");
    }
    /** A = the reality pinned first, B = the changed one, whichever of the two is on screen. */
    const realities = (l) => (fork.editing === "B" ? [fork.other, l] : [l, fork.other]);
    /** The comparison as a link payload: A and B whichever is on screen, the probe, and the source in focus. */
    function shareState(l) {
        if (!fork || trial)
            return null;
        const [a, b] = realities(l);
        const focus = ledSel ?? (l.sel?.kind === "emitter" ? l.sel.id : null);
        return { a: a.spec, b: b.spec, editing: fork.editing, probe: [l.probe[0], l.probe[1]], z: l.probeZ, w: l.probeW, focus };
    }
    const SHARE_GAP = 300;
    let shareKey = "", shareAt = -1e9, sharedOn = false;
    function solveLedger(l) {
        if (!fork)
            return;
        const [a, b] = realities(l);
        const key = `${l.rev}|${fork.id}|${l.probe.join(",")}|${l.probeZ},${l.probeW}`;
        if (led?.key === key) {
            job = null;
            return;
        }
        if (job?.key !== key) {
            fork.other.probe = l.probe;
            fork.other.probeZ = l.probeZ;
            fork.other.probeW = l.probeW;
            job = { key, gen: solveEffects(a, b, l.probe) };
        }
        const t0 = performance.now();
        do {
            const r = job.gen.next();
            if (r.done) {
                led = { key, value: r.value };
                job = null;
                return;
            }
        } while (performance.now() - t0 < 10);
    }
    const focusOf = (l, rows) => {
        const id = ledSel ?? (l.sel?.kind === "emitter" ? l.sel.id : null);
        return rows.find((r) => r.source === id) ?? rows.find((r) => r.change) ?? rows[0];
    };
    /** The focused source's path in both realities, the edited regions, and a ring on every source that changed. */
    function drawEffectPaths(c, l, value, focus) {
        const [a, b] = realities(l), { x0, y0, s } = geo;
        const X = (x) => x0 + x * s, Y = (y) => y0 + y * s;
        const causes = focus?.cause && focus.cause.kind !== "unknown" ? focus.cause.edits : [];
        const ids = (list) => new Set(list.flatMap((e) => e.parts.filter((p) => p.kind === "domain").map((p) => p.id)));
        const edited = ids(value.edits), blamed = ids(causes);
        c.save();
        c.beginPath();
        c.rect(x0, y0, SIZE * s, SIZE * s);
        c.clip();
        for (const id of edited)
            for (const w of [a, b]) {
                const d = w.tree.domains().find((q) => q.id === id);
                if (!d)
                    continue;
                c.strokeStyle = blamed.has(id) ? "#ffb454" : "rgba(255,180,84,0.45)";
                c.lineWidth = blamed.has(id) ? 2 : 1;
                c.setLineDash(w === a ? [3, 4] : []);
                c.beginPath();
                c.arc(X(d.centerRoot[0]), Y(d.centerRoot[1]), d.radiusRoot * s, 0, Math.PI * 2);
                c.stroke();
            }
        c.setLineDash([]);
        for (const r of value.rows) {
            const q = r.legsB[r.legsB.length - 1] ?? r.legsA[r.legsA.length - 1];
            if (!r.change || !q)
                continue;
            const first = (r.legsB.length ? r.legsB : r.legsA).find((g) => g.by === r.source) ?? q;
            c.strokeStyle = "#ffb454";
            c.lineWidth = 1.5;
            c.beginPath();
            c.arc(X(first.from[0]), Y(first.from[1]), 2.8 * s, 0, Math.PI * 2);
            c.stroke();
        }
        if (focus) {
            const points = (g) => [g.from, ...(g.via ?? [g.to])];
            const line = (g) => { c.beginPath(); points(g).forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.stroke(); };
            c.strokeStyle = hsl(focus.hue, 85, 65);
            c.lineWidth = 2.5;
            focus.legsB.forEach(line);
            // the stretches of the path that lie inside a region blamed for the change
            const stretches = (legs, w) => {
                for (const g of legs) {
                    const len = g.segments.reduce((n, q) => n + q.length, 0) || 1;
                    const pts = points(g), lens = pts.slice(1).map((q, k) => Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]));
                    const total = lens.reduce((n, d) => n + d, 0) || 1;
                    let at = 0;
                    for (const q of g.segments) {
                        const u = at / len, v = (at += q.length) / len;
                        if (!w.tree.get(q.domain).chain.some((d) => blamed.has(d.id)))
                            continue;
                        // the part of the drawn route between fractions u and v
                        let done = 0;
                        lens.forEach((d, k) => {
                            const lo = Math.max(u * total, done), hi = Math.min(v * total, done + d);
                            if (hi > lo) {
                                const xy = (m) => [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * (m - done) / d, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * (m - done) / d];
                                const p = xy(lo), r = xy(hi);
                                c.beginPath();
                                c.moveTo(X(p[0]), Y(p[1]));
                                c.lineTo(X(r[0]), Y(r[1]));
                                c.stroke();
                            }
                            done += d;
                        });
                    }
                }
            };
            c.strokeStyle = "#ffb454";
            c.lineWidth = 6;
            c.globalAlpha = 0.75;
            stretches(focus.legsB, b);
            if ([...blamed].some((id) => !b.spec.domains.some((d) => d.id === id)))
                stretches(focus.legsA, a);
            c.globalAlpha = 1;
            c.strokeStyle = "rgba(255,255,255,0.85)";
            c.lineWidth = 1;
            c.setLineDash([5, 5]);
            focus.legsA.forEach(line);
            c.setLineDash([]);
            // where its pulse stood when each mid-run law change struck it: solid diamond in the air, hollow before or after
            const stacked = new Map();
            for (const m of focus.strikes)
                for (const k of m.list) {
                    const px = X(k.at[0]), py = Y(k.at[1]), d = 1.7 * s;
                    const spotKey = `${Math.round(px)},${Math.round(py)}`, row = stacked.get(spotKey) ?? 0;
                    stacked.set(spotKey, row + 1);
                    c.beginPath();
                    c.moveTo(px, py - d);
                    c.lineTo(px + d, py);
                    c.lineTo(px, py + d);
                    c.lineTo(px - d, py);
                    c.closePath();
                    c.lineWidth = 1.5;
                    c.strokeStyle = "#ffd278";
                    c.setLineDash(m.world === "A" ? [2, 2] : []);
                    if (k.state === "flying") {
                        c.fillStyle = "#ffd278";
                        c.fill();
                    }
                    c.stroke();
                    c.setLineDash([]);
                    const tag = `${k.what && k.what !== "the arrival change" ? `${k.what}${k.undo ? " undo" : ""} ` : k.undo ? "undo " : ""}t ${String(+k.t.toFixed(1))}${k.state === "flying" ? "" : k.state === "arrived" ? " past" : " later"}`;
                    text(c, tag, px + d + 3, py - d + row * 10, 9, "#ffd278", "left", "700");
                }
        }
        c.lineWidth = 1;
        c.restore();
    }
    /** Start the two pulses of the flipped pair again, from just before the first one leaves. */
    function replayPair(l) {
        const pair = led?.value.order.pair;
        if (!pair)
            return;
        l.t = Math.max(0, Math.min(...pair.ends.map((e) => e.launch)) - 0.5);
        l.playing = true;
        pairStop = Math.min(TMAX, Math.max(...pair.ends.map((e) => e.t)) + 0.5);
    }
    /** v1.83: the first flipped pair on the map: both paths, both pulses in flight at the time on screen, and the verdict. */
    function drawPair(c, l, pair) {
        const { x0, y0, s } = geo, side = SIZE * s;
        const X = (x) => x0 + x * s, Y = (y) => y0 + y * s;
        const [first, second] = pair.ends, other = pair.world === "A" ? "B" : "A";
        const same = first.source === second.source;
        const name = (e) => (same ? `${e.source} pulse ${e.k}` : e.source);
        c.save();
        c.beginPath();
        c.rect(x0, y0, side, side);
        c.clip();
        pair.ends.forEach((e, i) => {
            const colour = hsl(e.hue, 85, 65);
            const pointsOf = (g) => [g.from, ...(g.via ?? [g.to])];
            c.strokeStyle = colour;
            e.legs.forEach((g, n) => {
                c.lineWidth = n === e.legs.length - 1 ? 2 : 1;
                c.setLineDash(pair.world === "A" ? [5, 4] : []);
                c.beginPath();
                pointsOf(g).forEach((q, k) => (k ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))));
                c.stroke();
            });
            c.setLineDash([]);
            const leg = e.legs[e.legs.length - 1];
            if (!leg)
                return;
            const pts = pointsOf(leg);
            if (l.t >= e.launch && l.t < e.t) {
                const length = pts.slice(1).reduce((n, q, k) => n + Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]), 0);
                const p = pointAlong(pts, coveredAt(e.run, l.t) * length);
                c.fillStyle = colour;
                c.beginPath();
                c.arc(X(p[0]), Y(p[1]), 1.6 * s, 0, Math.PI * 2);
                c.fill();
                c.strokeStyle = "#ffffff";
                c.lineWidth = 1.5;
                c.stroke();
            }
            const [fx, fy] = leg.from, right = fx > SIZE / 2, tx = X(fx) + (right ? -3 : 3) * s;
            const ty = Y(fy) + 3.6 * s + (same && i ? 26 : 0);
            text(c, `left ${i ? "2nd" : "1st"} · t ${e.launch.toFixed(1)}`, tx, ty, 10, colour, right ? "right" : "left", "700");
            text(c, `heard ${i ? "1st" : "2nd"} · t ${e.t.toFixed(1)}`, tx, ty + 13, 10, colour, right ? "right" : "left", "700");
        });
        const state = (e) => `${name(e)} ${l.t < e.launch ? "not yet sent" : l.t < e.t ? "in flight" : "heard"}`;
        const lines = [
            `${pair.world}: ${name(first)} leaves first, ${name(second)} is heard first`,
            `${other}: in order, ${name(first)} t ${first.other.t.toFixed(1)} then ${name(second)} t ${second.other.t.toFixed(1)}`,
            `now t ${l.t.toFixed(1)} · ${state(first)} · ${state(second)}`,
        ];
        // the verdict sits along the top unless a source of the pair is up there
        const starts = pair.ends.map((e) => e.legs[e.legs.length - 1]?.from[1] ?? SIZE / 2);
        const top = starts.some((v) => v < 18) && !starts.some((v) => v > SIZE - 18) ? y0 + side - 49 : y0 + 1;
        c.fillStyle = "rgba(3,5,9,0.88)";
        c.fillRect(x0 + 1, top, side - 2, 48);
        lines.forEach((q, i) => text(c, q, x0 + 8, top + 10 + i * 15, 10, i === 2 ? "#e8f1ff" : "#ffd278", "left", "700", side - 16));
        c.restore();
    }
    /** v1.74: the list beside the map: per source, what the change did, when the probe learns it, and why. */
    function drawLedger(c, l) {
        ledHits = [];
        const box = geo.led;
        if (!box)
            return;
        if (fork)
            solveLedger(l);
        const { x, y, w, h } = box, inner = w - 20;
        c.fillStyle = "rgba(255,255,255,0.03)";
        c.fillRect(x, y, w, h);
        c.strokeStyle = "rgba(201,166,255,0.4)";
        c.lineWidth = 1;
        c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        let cy = y + 15;
        const wrap = (str, size, width, max, weight = "400") => {
            c.font = `${weight} ${size}px ${FONT}`;
            return wrapLines((q) => c.measureText(q).width, str, width, max);
        };
        const para = (str, color, size = 10, max = 3, weight = "400", indent = 0) => {
            for (const ln of wrap(str, size, inner - indent, max, weight)) {
                text(c, ln, x + 10 + indent, cy, size, color, "left", weight, inner - indent);
                cy += size + 3;
            }
        };
        const soft = "rgba(200,215,235,0.75)", bright = "#e8f1ff", violet = "#c9a6ff", amber = "#ffd278";
        const button = (label, id, bx, by, bw) => {
            c.strokeStyle = "rgba(127,219,202,0.6)";
            c.lineWidth = 1;
            c.strokeRect(bx + 0.5, by + 0.5, bw - 1, 18);
            text(c, label, bx + bw / 2, by + 10, 10, "#7fdbca", "center", "700", bw - 6);
            ledHits.push({ id, x: bx, y: by, w: bw, h: 19 });
        };
        if (fork) {
            button("END", "act:fork", x + w - 40, cy - 10, 32);
            button(`SWAP→${fork.editing === "A" ? "B" : "A"}`, "act:swap", x + w - 96, cy - 10, 52);
        }
        para("What your change does", violet, 12, 1, "700");
        cy += 3;
        if (!fork) {
            para("Compare this world with a changed one.", bright, 11, 3);
            cy += 8;
            button("PIN THIS WORLD (FORK)", "act:fork", x + 10, cy - 8, inner);
            cy += 26;
            para("Then change one thing: move a source, edit a region or turn a law.", soft, 10, 3);
            cy += 5;
            para("This panel lists which sources differ, when your probe learns it, and why.", soft, 10, 3);
            cy += 16;
            button("SUN TEST: A REAL MEASUREMENT", "sun:open", x + 10, cy - 8, inner);
            return;
        }
        const [a, b] = realities(l);
        const value = led?.value;
        if (!value) {
            para("Reading both realities…", soft, 11);
            return;
        }
        const stale = job !== null;
        if (!value.edits.length) {
            para("A is pinned and nothing differs yet.", bright, 11, 3);
            cy += 4;
            para("Change one thing: move a source, edit a region or turn a law.", soft, 10, 4);
            cy += 16;
            button("SUN TEST: A REAL MEASUREMENT", "sun:open", x + 10, cy - 8, inner);
            return;
        }
        const focus = focusOf(l, value.rows);
        const pair = stale ? null : value.order.pair;
        if (view === "map") {
            // with the pair on the map, the edited regions stay and the single focused path steps aside
            drawEffectPaths(c, l, value, ledPair && pair ? undefined : focus);
            if (ledPair && pair)
                drawPair(c, l, pair);
        }
        const first = stale ? undefined : value.rows.filter((r) => r.change).sort((p, q) => p.change.t - q.change.t)[0];
        if (!stale) {
            para(first ? `Your probe ${first.change.t <= l.t ? "has known since" : "first learns of it at"} t ${first.change.t.toFixed(1)}, from ${first.source}.` : `Your probe sees no difference through t ${TMAX}.`, bright, 13, 3, "700");
            cy += 4;
        }
        value.edits.slice(0, 3).forEach((e) => para(`Changed: ${e.label}`, amber, 10, 2));
        if (value.edits.length > 3)
            para(`and ${value.edits.length - 3} more edits`, amber, 10, 1);
        const n = value.rows.filter((r) => r.change).length;
        para(stale ? "updating…" : `${n} of ${value.rows.length} sources differ at the probe${n ? "" : ` through t ${TMAX}`}`, soft, 10, 2);
        if (!stale && ledMore)
            for (const q of orderLines(value.order))
                para(q.text, q.tone === "warn" ? amber : q.tone === "good" ? "rgba(127,219,202,0.9)" : soft, 10, q.tone === "plain" ? 6 : 3);
        if (pair) {
            if (ledPair) {
                button("REPLAY THE PAIR", "replay", x + 10, cy - 7, (inner - 6) / 2);
                button("HIDE THE PAIR", "pair", x + 16 + (inner - 6) / 2, cy - 7, (inner - 6) / 2);
            }
            else
                button("PLAY THIS PAIR ON THE MAP", "pair", x + 10, cy - 7, inner);
            cy += 22;
        }
        button(ledMore ? "HIDE ORDER" : "ORDER DETAILS", "more", x + 10, cy - 7, (inner - 6) / 2);
        button("SUN TEST", "sun:open", x + 16 + (inner - 6) / 2, cy - 7, (inner - 6) / 2);
        cy += 26;
        const bottom = y + h - 34;
        if (ledJump) {
            const i = value.rows.indexOf(focus);
            if (i >= 0)
                ledStart = i;
            ledJump = false;
        }
        if (ledStart >= value.rows.length)
            ledStart = 0;
        let shown = ledStart;
        for (; shown < value.rows.length; shown++) {
            const r = value.rows[shown], on = r === focus;
            const body = [];
            const push = (t, color, size = 10, max = 3, weight = "400") => { for (const q of wrap(t, size, inner - 12, max, weight))
                body.push({ t: q, color, size, weight }); };
            if (r.change && r.cause) {
                push(changeText(r.change), bright);
                push(causeText(r.cause), amber, 10, 3, "700");
                if (on) {
                    for (const t of otherChanges(r.change))
                        push(t, soft);
                    if (r.change.a && r.change.b)
                        push(r.change.fired ? (r.change.flight ? "pulses leave and travel differently" : "pulses leave at other times") : r.change.flight ? "same launches, other flight time" : "same timing", soft);
                    if (r.path)
                        push(r.path, soft);
                    push(proofText(r.cause, r.source), "rgba(127,219,202,0.9)", 10, 4);
                }
            }
            else {
                if (r.offset)
                    push("edits cancel here", amber, 10, 1, "700");
                if (on) {
                    push(r.heard ? `same record through t ${TMAX}` : `never heard here by t ${TMAX}, in A or B`, soft);
                    if (r.path)
                        push(r.path, soft);
                    if (r.why)
                        push(r.why, "rgba(127,219,202,0.9)", 10, 4);
                }
            }
            const height = 16 + body.reduce((m, q) => m + q.size + 3, 0) + 4;
            if (cy + height > bottom && shown > ledStart)
                break;
            if (on) {
                c.fillStyle = "rgba(201,166,255,0.13)";
                c.fillRect(x + 4, cy - 9, w - 8, height);
            }
            c.fillStyle = hsl(r.hue, 80, 60);
            c.beginPath();
            c.arc(x + 14, cy, 4, 0, Math.PI * 2);
            c.fill();
            text(c, r.source, x + 24, cy, 12, bright, "left", "700", 60);
            const when = r.change ? `${r.change.t <= l.t ? "knows since" : "learns at"} t ${r.change.t.toFixed(1)}` : r.heard ? "unchanged" : "not heard";
            text(c, when, x + w - 10, cy, 10, r.change ? (r.change.t <= l.t ? amber : bright) : "rgba(127,219,202,0.8)", "right", "700");
            ledHits.push({ id: `row:${r.source}`, x: x + 4, y: cy - 9, w: w - 8, h: height });
            cy += 16;
            for (const q of body) {
                text(c, q.t, x + 22, cy, q.size, q.color, "left", q.weight, inner - 12);
                cy += q.size + 3;
            }
            cy += 4;
        }
        const left = value.rows.length - shown;
        if (left > 0 || ledStart > 0) {
            const by = y + h - 30;
            c.strokeStyle = "rgba(127,219,202,0.6)";
            c.strokeRect(x + 8.5, by + 0.5, w - 17, 18);
            text(c, left > 0 ? `${left} more below` : "back to the first", x + w / 2, by + 10, 10, "#7fdbca", "center", "700");
            ledHits.push({ id: left > 0 ? `page:${shown}` : "page:0", x: x + 8, y: by, w: w - 16, h: 19 });
        }
        text(c, "dashed A · solid B · amber edited · LINK = A+B", x + 10, y + h - 6, 9, "rgba(180,200,220,0.6)", "left", "400", inner);
    }
    const OM = 24;
    let omap = false, omKey = "", omNext = 0;
    const om = [];
    /** ORDER map (sandbox): where in the plane a probe hears events in order right now. Filled a few ms per frame. */
    function drawOrderMap(c, l) {
        if (!omap || trial || isBent(l))
            return;
        const key = `${l.rev}|${Math.floor(l.t)}`, cell = SIZE / OM, t0 = performance.now();
        if (key !== omKey) {
            omKey = key;
            omNext = 0;
        }
        for (; omNext < OM * OM && performance.now() - t0 < 8; omNext++)
            om[omNext] = orderAtPos(l, [(omNext % OM + 0.5) * cell, (Math.floor(omNext / OM) + 0.5) * cell]);
        om.forEach((v, i) => {
            if (!v)
                return;
            c.fillStyle = v === 1 ? "rgba(127,219,202,0.22)" : "rgba(255,80,100,0.22)";
            c.fillRect(geo.x0 + (i % OM) * cell * geo.s, geo.y0 + Math.floor(i / OM) * cell * geo.s, cell * geo.s + 0.5, cell * geo.s + 0.5);
        });
    }
    /** Trial Forge authoring: the goal, the sealed broken start, and the last sealed trial */
    const fg = { free: undefined, goal: null, start: null, startProbe: null, t: 0, last: null, judged: null };
    const cur = () => custom ?? TRIALS[trial?.idx ?? 0];
    /** the laws the toolbar shows: the player's guess in a hidden-law trial, else the world's */
    const shown = (l) => trial?.guess ?? lawsOf(l.spec);
    const HOLD = 1;
    const wf = new Map();
    const say = (t, now = performance.now()) => { toast = { text: t, until: now + 1800 }; };
    function layout(ctx, w, h) {
        const l = lab;
        const laws = shown(l);
        const B = (id, label) => ({ id, label, g: "build" });
        const R = (id, label) => ({ id, label, g: "run" });
        const arriveItems = () => {
            const list = arrivesOf(l.spec), i = arriveIndex(l);
            if (i < 0)
                return [{ id: "arrive", label: "ARRIVE", brk: true, g: "laws" }];
            // the knobs edit the change the scrub time is in the era of; what they show is measured against the regime that change strikes on
            const a = list[i], reg = regimeBefore(l.spec, i);
            const lim = a.limit === undefined ? "SAME" : a.limit === null ? "OFF" : `×${a.limit}`;
            return [
                { id: "arrive", label: `ARRIVE·${a.name ? `${a.name}·` : ""}t${Math.round(a.t)}`, brk: true, g: "laws" },
                { id: "arrive:time", label: `ARR·TIME·${(a.time ?? reg.time).toUpperCase()}`, g: "laws" },
                { id: "arrive:medium", label: `ARR·MEDIUM·${(a.medium ?? reg.medium).toUpperCase()}`, g: "laws" },
                { id: "arrive:limit", label: `ARR·LIMIT·${lim}`, g: "laws" },
                { id: "arrive:until", label: `ARR·REVERT·${a.until === undefined ? "NEVER" : `t${Math.round(a.until)}`}`, g: "laws" },
                // a front needs ONE change; with a front the change takes no company (+ARR hidden)
                ...(list.length === 1 ? [{ id: "arrive:front", label: a.front ? `ARR·FRONT·×${+(a.front.speed / l.spec.rootSpeed).toFixed(2)}` : "ARR·FRONT", g: "laws" }] : []),
                ...(a.front ? [{ id: "arrive:origin", label: "ARR·ORIGIN", g: "laws" }] : []),
                ...(list.length < ARRIVE_MAX && !a.front ? [{ id: "arrive:add", label: "+ARR", g: "laws" }] : []),
            ];
        };
        const items = [
            ...TOOLS.map((t) => B(t.id, t.label)),
            R("play", l.playing ? "PAUSE" : "PLAY"),
            R("speed", `×${SPEEDS[l.speedIdx]}`),
            R("heat", l.heat ? "HEAT ✓" : "HEAT"),
            R("omap", omap ? "OMAP ✓" : "OMAP"),
            R("haven", "HAVEN"),
            ...(trial ? [] : [R("fork", fork ? "FORK ✓" : "FORK"), ...(fork ? [R("swap", `SWAP→${fork.editing === "A" ? "B" : "A"}`)] : [])]),
            R("zeta", "ZETA"), B("cut", "CUT"), B("uncut", l.spec.cuts?.length ? `UNCUT·${l.spec.cuts.length}` : "UNCUT"),
            ...(trial?.hidden ? [] : [R("court", courtOpen ? "COURT ✓" : "COURT")]),
            R("link", "LINK"), ...(trial?.done && pinSeed !== null && !custom && hooks.dailyText ? [R("share", "SHARE")] : []), R("reset", "RESET"), R("menu", "MENU"),
            R("view", view === "st" ? "VIEW·SPACETIME" : view === "sl" ? "VIEW·SLICE" : "VIEW·MAP"),
            ...(view === "sl" ? [R("plane", `PLANE·${planeOf(l).join("").toUpperCase()}`)] : []),
            // v1.72: touch screens have no - = keys
            ...(l.spec.domains.length > 0 ? [B("clock:-1", "CLOCK−"), B("clock:1", "CLOCK+")] : []),
            B("bulk", l.spec.bulk ? (l.spec.bulk2 ? "BULK·4D" : "BULK·3D") : "BULK·OFF"),
            ...(l.spec.bulk ? [B("slide", `SLIDE·${(() => { const q = l.sel?.kind === "emitter" ? l.spec.emitters.find((x) => x.id === l.sel?.id) : undefined; return q?.vz === undefined ? "OFF" : `${q.vz > 0 ? "+" : ""}${q.vz}`; })()}`)] : []),
            B("move", `MOVE·${(() => { const q = l.sel?.kind === "emitter" ? l.spec.emitters.find((x) => x.id === l.sel?.id) : undefined; return q && traveling(q) ? `${q.vx ?? 0},${q.vy ?? 0}` : "OFF"; })()}`),
            ...(trial ? [] : [{ id: "goal", label: `GOAL·${(fg.goal?.kind ?? "off").toUpperCase()}`, g: "forge" }, { id: "seal", label: fg.start ? "SEAL·REPAIR" : "SEAL", g: "forge" }, { id: "free", label: `FREE·${fg.free ? fg.free.toUpperCase() : "OFF"}`, g: "forge" }]),
            ...LAW_KEYS.map((k, i) => ({ id: `law:${k}`, label: lawLabel(k, laws), brk: i === 0, g: "laws" })),
            { id: "lawful", label: "LAWFUL", g: "laws" },
            ...(trial && inAfter() && l.spec.epoch && trial.post ? [
                { id: "epoch:dim", label: `THEN·DIM·${trial.post.dim}`, brk: true, g: "laws" },
                ...(inFree() ? [{ id: "epoch:spread", label: `THEN·SPREAD·${trial.post.spread ?? 1}`, g: "laws" }] : [{ id: "epoch:gauss", label: `THEN·${trial.post.gauss.toUpperCase()}`, g: "laws" }]),
                ...(inCold() || inHushed() ? [{ id: "epoch:loss", label: `THEN·LOSS·${trial.post.loss ?? 0}`, g: "laws" }] : []),
                ...(inHushed() ? [{ id: "epoch:noise", label: `THEN·NOISE·${trial.post.noise ?? 0}`, g: "laws" }] : []),
                ...(inLong() ? [{ id: "epoch:lossPow", label: `THEN·ABSORB·${trial.post.lossPow ?? 1}`, g: "laws" }, { id: "epoch:noisePow", label: `THEN·FADE·${trial.post.noisePow ?? 1}`, g: "laws" }] : []),
                { id: "epoch:join", label: `JOIN·${trial.post.join.toUpperCase()}`, g: "laws" },
            ] : trial && inSeam() && l.spec.epoch ? [
                { id: "epoch:gauss", label: `THEN·${l.spec.epoch.post.gauss.toUpperCase()}`, brk: true, g: "laws" },
                { id: "epoch:join", label: `JOIN·${l.spec.epoch.join.toUpperCase()}`, g: "laws" },
            ] : trial && inFront() && l.spec.epoch?.front ? [
                { id: "epoch:front", label: `FRONT·×${+(l.spec.epoch.front.speed / l.spec.rootSpeed).toFixed(2)}`, brk: true, g: "laws" },
            ] : trial ? [] : (() => {
                const eps = epochsOf(l.spec), cur = eps[epochIndex(l)], several = eps.length > 1;
                return [
                    { id: "epoch", label: cur ? (several ? `EPOCH·${epochIndex(l) + 1}/${eps.length}·t${Math.round(cur.t)}` : `EPOCH·t${Math.round(cur.t)}`) : "EPOCH", brk: true, g: "laws" },
                    ...(cur ? [
                        { id: "epoch:dim", label: `THEN·DIM·${cur.post.dim}`, g: "laws" },
                        { id: "epoch:gauss", label: `THEN·${cur.post.gauss.toUpperCase()}`, g: "laws" },
                        { id: "epoch:join", label: `JOIN·${cur.join.toUpperCase()}`, g: "laws" },
                        { id: "epoch:front", label: cur.front ? `FRONT·×${+(cur.front.speed / l.spec.rootSpeed).toFixed(2)}` : "FRONT", g: "laws" },
                        ...(cur.front ? [{ id: "epoch:origin", label: "ORIGIN", g: "laws" }] : []),
                        { id: "epoch:loss", label: `THEN·LOSS·${cur.post.loss}`, g: "laws" },
                        { id: "epoch:noise", label: `THEN·NOISE·${cur.post.noise}`, g: "laws" },
                        { id: "epoch:spread", label: `THEN·SPREAD·${cur.post.spread ?? "AUTO"}`, g: "laws" },
                        { id: "epoch:lossPow", label: `THEN·ABSORB·${cur.post.lossPow ?? "AUTO"}`, g: "laws" },
                        { id: "epoch:noisePow", label: `THEN·FADE·${cur.post.noisePow ?? "AUTO"}`, g: "laws" },
                        ...(!eps[0].front ? [{ id: "epoch:add", label: "+EPOCH", g: "laws" }] : []),
                    ] : []),
                ];
            })()),
            ...(trial ? [] : arriveItems()),
        ];
        if (hooks.rail && w >= 640) {
            railLayout(ctx, w, h, items, isLawful(laws));
            return;
        }
        const narrow = w < 640;
        const groups = ["build", "run", "laws", ...(trial ? [] : ["forge"])];
        if (narrow && !groups.includes(tbGroup))
            tbGroup = "build";
        const shownItems = narrow
            ? [...groups.map((g) => ({ id: `grp:${g}`, label: g.toUpperCase(), g: "sel" })), ...items.filter((it) => it.g === tbGroup)]
            : items;
        btns = [];
        let x = 8, y = 8;
        ctx.font = `700 11px ${FONT}`;
        let sawGroupRow = false;
        for (const it of shownItems) {
            if (narrow && !sawGroupRow && it.g !== "sel") {
                sawGroupRow = true;
                x = 8;
                y += 34;
            }
            const bw = Math.max(46, Math.ceil(ctx.measureText(it.label).width) + 18);
            if (it.brk && x > 8) {
                x = 8;
                y += 34;
            }
            if (x + bw > w - 8) {
                x = 8;
                y += 34;
            }
            btns.push({ id: it.id, label: it.label, x, y, w: bw, h: 28 });
            x += bw + 6;
        }
        const tbH = y + 36;
        const avail = Math.max(120, Math.min(w - 16, h - tbH - BOT_H - 8));
        const st = { x: 8, y: tbH + 4, w: w - 16, h: Math.max(120, h - tbH - BOT_H - 8) };
        let s = avail / SIZE, x0 = (w - s * SIZE) / 2, y0 = tbH + 4;
        if (view === "st") {
            // the map shrinks to a fully interactive inset in the top-left of the diagram
            const side = Math.max(110, Math.min(st.w * 0.28, st.h * 0.26));
            s = side / SIZE;
            x0 = st.x + 46;
            y0 = st.y + 12;
        }
        geo = {
            st, w, h, s, x0, y0, tbH, botTop: h - BOT_H,
            trackX0: 64, trackX1: w - 20, trackY: h - BOT_H + 20,
        };
    }
    /** v1.73 desktop workspace: steps and their tools on the left, the world as large as the window allows. */
    function railLayout(ctx, w, h, items, lawful) {
        const stageOf = (it) => ["play", "speed", "view", "link", "share", "reset", "menu"].includes(it.id) ? "foot"
            : /^(epoch|arrive)/.test(it.id) ? "change" : it.g === "laws" ? "laws" : it.g === "forge" || ["fork", "swap", "court"].includes(it.id) ? "test"
                : ["heat", "omap", "haven", "zeta", "plane"].includes(it.id) ? "observe" : "build";
        ctx.font = `700 11px ${FONT}`;
        btns = [["build", "1  BUILD"], ["laws", lawful ? "2  LAWS" : "2  LAWS •"], ["change", "3  CHANGE"], ["observe", "4  OBSERVE"], ["test", "5  TEST"]]
            .map(([id, label], i) => ({ id: `stage:${id}`, label, x: 8 + (i % 2) * 136, y: 8 + Math.floor(i / 2) * 28, w: 132, h: 24 }));
        let col = 0, y = 106;
        const put = (name) => {
            for (const it of items.filter((q) => stageOf(q) === name)) {
                const wide = ctx.measureText(it.label).width > 124;
                if ((wide || it.brk) && col) {
                    col = 0;
                    y += 22;
                }
                btns.push({ id: it.id, label: it.label, x: 8 + col * 136, y, w: wide ? 268 : 132, h: 20 });
                if (wide || col) {
                    col = 0;
                    y += 22;
                }
                else
                    col = 1;
            }
            if (col) {
                col = 0;
                y += 22;
            }
        };
        put(stage);
        y += 6;
        put("foot");
        const R = 280, st = { x: R, y: 8, w: w - R - 8, h: Math.max(120, h - BOT_H - 16) };
        // the comparison panel takes the right of the stage from the moment the Observatory opens
        const want = view === "map" && !trial, pw = Math.min(420, Math.max(268, st.w - st.h));
        const panel = want && st.w - pw - 8 >= 240;
        let s = Math.max(120, Math.min(panel ? st.w - pw - 8 : st.w, st.h)) / SIZE, x0 = trial || panel ? R : R + (st.w - s * SIZE) / 2, y0 = 8;
        if (view === "st") {
            const side = Math.max(110, Math.min(st.w * 0.28, st.h * 0.26));
            s = side / SIZE;
            x0 = st.x + 46;
            y0 = st.y + 12;
        }
        const lx = x0 + SIZE * s + 8, led = panel ? { x: lx, y: 8, w: Math.min(440, w - lx - 8), h: st.h } : undefined;
        geo = { led, st, w, h, s, x0, y0, tbH: 4, botTop: h - BOT_H, trackX0: 64, trackX1: w - 20, trackY: h - BOT_H + 20 };
    }
    const toWorld = (px, py) => [(px - geo.x0) / geo.s, (py - geo.y0) / geo.s];
    const inWorld = (p) => p[0] >= 0 && p[0] <= SIZE && p[1] >= 0 && p[1] <= SIZE;
    function openShelfAt(idx) {
        const all = shelf(), i = ((idx % all.length) + all.length) % all.length;
        pinSeed = null;
        shelfIdx = i;
        custom = asTrial(all[i].trial);
        begin(custom, -1);
    }
    function startTrial(idx, pin = null) {
        const n = TRIALS.length, i = ((idx % n) + n) % n;
        custom = null;
        shelfIdx = null;
        pinSeed = pin;
        begin(TRIALS[i], i);
    }
    function begin(t, i) {
        const seed = pinSeed !== null && !custom ? pinSeed : (hooks.seedBase?.() ?? 0) + ++attempt;
        lab = newLab(t.world(seed));
        stage = lab.spec.epoch || lab.spec.arrive ? "change" : "laws"; // most trials turn a law
        lab.t = t.t;
        dropFork();
        if (t.probe)
            placeProbe(lab, t.probe);
        lastRev = -1;
        view = "map";
        planeIdx = 0;
        sliceDrag = false;
        drag = null;
        scrubbing = false;
        loopFrom = null;
        toast = null;
        wf.clear();
        trial = { idx: i, held: 0, secs: 0, edits: 0, done: false, res: { ok: false, status: "" }, seed, hidden: t.hidden !== undefined || t.thenHidden !== undefined, guess: t.hidden ? { ...LAWFUL } : null,
            post: t.thenHidden ? (t.id === "free" ? freeStart(lawsOf(lab.spec).dim) : t.id === "long" ? longStart(lawsOf(lab.spec).dim) : t.id === "hushed" ? hushedStart(lawsOf(lab.spec).dim) : t.id === "cold" ? coldStart(lawsOf(lab.spec).dim) : aftermathStart(lawsOf(lab.spec).dim)) : null };
        fg.goal = null;
        fg.start = null;
        fg.startProbe = null;
        fg.free = undefined;
    }
    function activate(id) {
        if (id.startsWith("grp:")) {
            tbGroup = id.slice(4);
            return;
        }
        if (id.startsWith("stage:")) {
            stage = id.slice(6);
            return;
        }
        const l = lab;
        if (id === "play") {
            if (l.t >= TMAX)
                l.t = 0;
            l.playing = !l.playing;
        }
        else if (id === "speed")
            l.speedIdx = (l.speedIdx + 1) % SPEEDS.length;
        else if (id === "haven") {
            if (trial || isBent(l))
                say(trial ? "HAVEN is off in trials" : "HAVEN needs straight paths");
            else {
                const p = findHaven(l);
                if (p) {
                    moveSel(l, { kind: "probe", id: "probe" }, p);
                    l.sel = { kind: "probe", id: "probe" };
                }
                say(p ? `HAVEN: in order for the next ${HAVEN_SPAN} s` : `no haven found for the next ${HAVEN_SPAN} s`);
            }
        }
        else if (id.startsWith("clock:")) {
            if (l.sel?.kind === "domain")
                adjust(l, l.sel, "rate", id === "clock:1" ? 1 : -1);
            else
                say("select a domain first");
        }
        else if (id === "fork") {
            if (fork) {
                dropFork();
                say("fork dropped: one reality again");
            }
            else if (!trial) {
                fork = { other: forkLab(l), editing: "B", id: ++forks };
                say("pinned as reality A · now change the world (B)");
            }
        }
        else if (id === "swap") {
            if (fork) {
                fork = { other: swapFork(l, fork.other), editing: fork.editing === "A" ? "B" : "A", id: ++forks };
                loopFrom = null;
                wf.clear();
                say(`now in reality ${fork.editing}`);
            }
        }
        else if (id === "omap") {
            if (!trial) {
                omap = !omap;
                say(omap ? "ORDER MAP: teal = in order, red = inverted" : "ORDER MAP off");
            }
        }
        else if (id === "heat") {
            if (l.heat)
                l.heat = null;
            else {
                const target = l.sel?.kind === "emitter" ? l.sel.id : l.spec.emitters[0]?.id;
                if (!target || !computeHeat(l, target))
                    say("add an emitter first");
            }
        }
        else if (id === "share") {
            if (trial?.done && pinSeed !== null && !custom && hooks.dailyText) {
                const d = designOf(trial.seed);
                const laws = 1 + (d.loss > 0 ? 1 : 0) + (d.noise > 0 ? 1 : 0) + (d.limit !== undefined ? 1 : 0);
                void hooks.copy(hooks.dailyText({ laws, secs: trial.secs, edits: trial.edits })).then((ok) => say(ok ? "result copied" : "copy unavailable"));
            }
        }
        else if (id === "link") {
            const ab = hooks.abLink ? shareState(l) : null;
            void hooks.copy(ab && hooks.abLink ? hooks.abLink(ab) : hooks.link(l.spec)).then((ok) => say(ok ? (ab ? "comparison link copied: A and B" : "link copied") : "copy unavailable"));
        }
        else if (id === "reset") {
            const keepTool = l.tool;
            if (trial) {
                if (custom)
                    begin(custom, -1);
                else
                    startTrial(trial.idx, pinSeed);
                say("trial reset");
                return;
            }
            lab = newLab(defaultWorld());
            lab.tool = keepTool;
            dropFork();
            wf.clear();
            say("world reset");
        }
        else if (id === "court") {
            if (trial?.hidden)
                say("the court would read out the hidden laws");
            else
                courtOpen = !courtOpen;
        }
        else if (id === "goal")
            cycleGoal(l);
        else if (id === "seal")
            seal(l);
        else if (id === "free")
            cycleFree();
        else if (id === "bulk") {
            const h = cycleBulk(l);
            wf.clear();
            say(h === 0 ? "bulk OFF: flat plane" : h === 1 ? "bulk 3D: a hidden axis (Z / Shift+Z), DIM 3" : "bulk 4D: a second hidden axis (I / Shift+I), DIM 4");
        }
        else if (id === "move") {
            const nv = l.sel ? cycleTravel(l, l.sel) : null;
            if (nv === null)
                say("select a free emitter, then MOVE it through the plane");
            else {
                wf.clear();
                say(nv[0] === 0 && nv[1] === 0 ? "travel off" : `travels (${nv[0]}, ${nv[1]}) per second`);
            }
        }
        else if (id === "slide") {
            const nv = l.sel ? cycleSlide(l, l.sel) : null;
            if (nv === null)
                say("select a free emitter, then SLIDE it through the hidden axis");
            else {
                wf.clear();
                say(nv === 0 ? "slide off" : `slides z ${nv > 0 ? "+" : ""}${nv} per second`);
            }
        }
        else if (id === "zeta") {
            const sl = l.sel;
            if (sl?.kind !== "emitter")
                say("select a free-running emitter, then ZETA");
            else {
                const on = toggleZeta(l, sl.id);
                wf.clear();
                say(on === null ? "a relay follows its source: it cannot keep zeta time" : on ? `${sl.id} now pulses at the zeta zeros (- = scale)` : `${sl.id} back to a metronome`);
            }
        }
        else if (id === "cut") {
            if (l.sel?.kind !== "emitter")
                say("select an emitter, then CUT its highlighted pulse");
            else {
                const c = causalCone(l, spacetime(l), l.sel.id, l.t - 0.3 * SPAN);
                if (!c)
                    say("no pulse to cut yet");
                else if (isEcho(c.origin.k))
                    say("that pulse is an echo: cut the pulse that caused it");
                else {
                    toggleCut(l, c.origin.emitter, c.origin.k);
                    wf.clear();
                    say(`cut ${c.origin.emitter} pulse ${c.origin.k}`);
                }
            }
        }
        else if (id === "uncut") {
            clearCuts(l);
            wf.clear();
            say("history restored");
        }
        else if (id === "view") {
            const hasSlice = hiddenAxes(l.spec) > 0;
            view = view === "map" ? "st" : view === "st" && hasSlice ? "sl" : "map";
            wf.clear();
            sliceDrag = false;
            say(view === "st" ? "spacetime: probe frame" : view === "sl" ? "slice: two axes shown, the rest held at the probe" : "map view");
        }
        else if (id === "plane") {
            planeIdx = (planeIdx + 1) % planes(l).length;
            say(`plane ${planeOf(l).join("").toUpperCase()}`);
        }
        else if (id === "menu")
            hooks.onExit();
        else if (id === "lawful") {
            if (trial?.guess) {
                trial.guess = { ...LAWFUL };
                say("guess reset to lawful");
                return;
            }
            if (inAfter()) {
                say("the first regime is measured: only THEN·DIM, THEN·GAUSS and JOIN are knobs");
                return;
            }
            if (inSeam()) {
                say("the seam is data: LAWFUL would erase it");
                return;
            }
            if (inFront()) {
                say("the front is data: LAWFUL would erase it");
                return;
            }
            resetLaws(l);
            wf.clear();
            say("laws restored: lawful");
        }
        else if (id.startsWith("law:"))
            lawStep(id.slice(4));
        else if (id === "epoch" || id.startsWith("epoch:"))
            epochStep(l, id);
        else if (id === "arrive" || id.startsWith("arrive:"))
            arriveStep(l, id);
        else
            l.tool = id;
    }
    function cycleGoal(l) {
        if (trial)
            return;
        const order = [null, ...GOAL_KINDS];
        const next = order[(order.indexOf(fg.goal?.kind ?? null) + 1) % order.length];
        fg.start = null;
        fg.judged = null;
        if (!next) {
            fg.goal = null;
            fg.free = undefined;
            say("forge off");
            return;
        }
        const selE = l.sel?.kind === "emitter" ? l.spec.emitters.find((e) => e.id === l.sel?.id) : undefined;
        let target;
        if (next === "conserved" || next === "flat")
            target = (selE ?? l.spec.emitters[0])?.id;
        if (next === "baseline")
            target = (selE?.zeta !== undefined ? selE : l.spec.emitters.find((e) => e.zeta !== undefined))?.id;
        if (next === "unseen")
            target = l.sel?.kind === "domain" ? l.sel.id : l.spec.domains[0]?.id;
        fg.goal = { kind: next, ...(target ? { target } : {}) };
        if (!canFree(fg.goal))
            fg.free = undefined;
        const pr = goalProblems(l.spec, fg.goal);
        say(pr.length ? `${goalTitle(next)}: ${pr[0]}` : `${goalTitle(next)}: break the world, SEAL, repair it, SEAL`);
    }
    function seal(l) {
        const g = fg.goal;
        if (trial)
            return;
        if (!g) {
            say("pick a GOAL first (F)");
            return;
        }
        const pr = goalProblems(l.spec, g);
        if (pr.length) {
            say(pr[0]);
            return;
        }
        if (!fg.start) {
            const w = judge(JSON.parse(JSON.stringify(l.spec)), g, keepOf(l.spec, g, fg.free, probeOf(l)), Math.round(l.t * 10) / 10, probeOf(l));
            if (w.ok) {
                say("this world already passes: break it first, then SEAL");
                return;
            }
            fg.start = JSON.parse(JSON.stringify(l.spec));
            fg.startProbe = probeOf(l);
            fg.t = l.t;
            fg.judged = null;
            say("start sealed · now REPAIR the world, then SEAL again");
            return;
        }
        const r = forge("", g, fg.t, fg.start, l.spec, fg.startProbe ?? undefined, probeOf(l), fg.free);
        if (!r.ok) {
            say(r.why);
            return;
        }
        fg.last = r.trial;
        fg.start = null;
        fg.judged = null;
        const url = hooks.trialLink ? hooks.trialLink(r.trial) : hooks.link(r.trial.world);
        void hooks.copy(url).then((ok) => say(ok ? "trial link copied: share it" : "copy unavailable"));
    }
    /** FREE: leave one law (PATH) as the knob of a probe trial: the probe is pinned, the law is what the player turns */
    function cycleFree() {
        if (trial)
            return;
        if (!fg.goal || !canFree(fg.goal)) {
            say("FREE needs GOAL ORDERED or CAUSAL");
            return;
        }
        fg.free = fg.free ? undefined : "path";
        fg.start = null;
        fg.judged = null;
        say(fg.free ? "PATH is free: pin the probe, SEAL the failing start, flip PATH, SEAL" : "free law off");
    }
    /** live verdict for the Forge panel, judged on a neutral lab (what a player of the link would see) */
    function forgeJudge(l) {
        const g = fg.goal;
        const t = fg.start ? Math.round(fg.t * 10) / 10 : Math.round(l.t * 2) / 2;
        const key = `${l.rev}|${t}|${g.kind}|${g.target ?? ""}|${fg.free ?? ""}|${fg.start ? 1 : 0}|${l.probe[0]},${l.probe[1]},${l.probeZ},${l.probeW}`;
        if (fg.judged?.key === key)
            return fg.judged.res;
        const pr = goalProblems(l.spec, g);
        const spec = JSON.parse(JSON.stringify(l.spec));
        const res = pr.length ? { ok: false, status: pr[0] } : judge(spec, g, keepOf(fg.start ?? l.spec, g, fg.free, fg.startProbe ?? probeOf(l)), t, probeOf(l));
        fg.judged = { key, res };
        return res;
    }
    const inSeam = () => !custom && !!trial && TRIALS[trial.idx]?.id === "seam";
    const inFront = () => !custom && !!trial && TRIALS[trial.idx]?.id === "front";
    const inCold = () => !custom && !!trial && TRIALS[trial.idx]?.id === "cold";
    const inLong = () => !custom && !!trial && TRIALS[trial.idx]?.id === "long";
    const inHushed = () => !custom && !!trial && (TRIALS[trial.idx]?.id === "hushed" || inLong());
    const inFree = () => !custom && !!trial && TRIALS[trial.idx]?.id === "free";
    const inAfter = () => !custom && !!trial && (TRIALS[trial.idx]?.id === "aftermath" || inCold() || inHushed() || inFree());
    /** ARRIVE: ordered, named changes of the arrival-side laws (TIME / MEDIUM / LIMIT) at the scrub time. Sandbox only. */
    function arriveStep(l, id) {
        if (trial) {
            say("arrival-side changes are not part of a trial");
            return;
        }
        if (id === "arrive") {
            if (l.spec.arrive) {
                const n = arrivesOf(l.spec).length, a = arrivesOf(l.spec)[arriveIndex(l)];
                clearArrive(l);
                say(n === 1 ? "ARRIVE removed: the arrival laws never change" : `ARRIVE ${a.name ?? ""} removed (${n - 1} left)`.replace("  ", " "));
            }
            else {
                const why = setArrive(l);
                if (why)
                    say(why);
                else
                    say(`ARRIVE at t ${Math.round(l.spec.arrive?.t ?? 0)}s: TIME flips there (ARR knobs choose what changes)`);
            }
            wf.clear();
            return;
        }
        if (!l.spec.arrive) {
            say("press ARRIVE first (it strikes at the scrub time)");
            return;
        }
        if (id === "arrive:add") {
            const why = addArrive(l);
            if (why) {
                say(why);
                return;
            }
            const list = arrivesOf(l.spec), a = list[list.length - 1];
            say(`${a.name} at t ${Math.round(a.t)}s: TIME flips there (scrub to a change to edit it)`);
            wf.clear();
            return;
        }
        if (id === "arrive:front") {
            const why = cycleArriveFront(l);
            if (why) {
                say(why);
                return;
            }
            const f = l.spec.arrive?.front;
            say(f ? `ARRIVE front from (${Math.round(f.x)},${Math.round(f.y)}) at ×${+(f.speed / l.spec.rootSpeed).toFixed(2)} root: the change spreads` : "no front: the change strikes everywhere at once");
            wf.clear();
            return;
        }
        if (id === "arrive:origin") {
            say(moveArriveFront(l) ? `ARRIVE front origin → probe (${Math.round(l.probe[0])},${Math.round(l.probe[1])})` : "press ARR·FRONT first");
            wf.clear();
            return;
        }
        let note = "";
        if (id === "arrive:until") {
            const before = JSON.stringify(arrivesOf(l.spec)), why = toggleRevert(l);
            if (why && JSON.stringify(arrivesOf(l.spec)) === before) {
                say(why);
                return;
            }
            if (why)
                note = ` · ${why}`;
        }
        else
            cycleArrive(l, id.slice(7));
        wf.clear();
        const a = arrivesOf(l.spec)[arriveIndex(l)];
        say(a ? `ARRIVE ${a.name ? `${a.name} ` : ""}t${Math.round(a.t)}: ${arriveTag(a, l.spec.rootSpeed)}${note}` : "nothing changes any more: ARRIVE removed");
    }
    function epochStep(l, id) {
        if (trial && inAfter() && trial.post && l.spec.epoch) {
            if (id === "epoch:dim" || (id === "epoch:gauss" && !inFree()) || (id === "epoch:spread" && inFree()) || id === "epoch:join" || ((id === "epoch:loss") && (inCold() || inHushed())) || (id === "epoch:noise" && inHushed()) || ((id === "epoch:lossPow" || id === "epoch:noisePow") && inLong())) {
                const g = trial.post;
                if (id === "epoch:lossPow")
                    g.lossPow = POW_CHOICES[(Math.max(0, POW_CHOICES.indexOf(g.lossPow ?? 1)) + 1) % POW_CHOICES.length];
                else if (id === "epoch:noisePow")
                    g.noisePow = POW_CHOICES[(Math.max(0, POW_CHOICES.indexOf(g.noisePow ?? 1)) + 1) % POW_CHOICES.length];
                else if (id === "epoch:noise")
                    g.noise = NOISE_STEPS[(Math.max(0, NOISE_STEPS.indexOf(g.noise ?? 0)) + 1) % NOISE_STEPS.length];
                else if (id === "epoch:loss")
                    g.loss = LOSS_STEPS[(Math.max(0, LOSS_STEPS.indexOf(g.loss ?? 0)) + 1) % LOSS_STEPS.length];
                else if (id === "epoch:spread")
                    g.spread = SPREAD_STEPS[(Math.max(0, SPREAD_STEPS.indexOf(g.spread ?? 1)) + 1) % SPREAD_STEPS.length];
                else if (id === "epoch:dim")
                    g.dim = g.dim >= DIM_MAX ? DIM_MIN : g.dim + 1;
                else if (id === "epoch:gauss")
                    g.gauss = g.gauss === "holds" ? "leaky" : g.gauss === "leaky" ? "runaway" : "holds";
                else
                    g.join = g.join === "flux" ? "energy" : "flux";
                say(`guess after t ${Math.round(l.spec.epoch.t)}: ${id === "epoch:dim" ? `D${g.dim}` : id === "epoch:spread" ? `spread ${g.spread}` : id === "epoch:gauss" ? g.gauss : id === "epoch:loss" ? `loss ${g.loss}` : id === "epoch:noise" ? `noise ${g.noise}` : id === "epoch:lossPow" ? `absorption length exponent ${g.lossPow}` : id === "epoch:noisePow" ? `fade length exponent ${g.noisePow}` : `${g.join} join`}`);
                return;
            }
            say("the change is measured: only THEN·DIM, THEN·GAUSS and JOIN are knobs (they turn your guess)");
            return;
        }
        if (trial && !(inSeam() && l.spec.epoch && (id === "epoch:gauss" || id === "epoch:join")) && !(inFront() && l.spec.epoch?.front && id === "epoch:front")) {
            say(inSeam() ? "the seam is measured: only THEN·GAUSS and JOIN are knobs" : inFront() ? "the front is measured: only its speed (FRONT) is a knob" : "epochs are not part of a trial");
            return;
        }
        if (id === "epoch") {
            const had = !!l.spec.epoch;
            if (had) {
                const n = epochsOf(l.spec).length, i = epochIndex(l);
                clearEpoch(l);
                say(n > 1 ? `change ${i + 1} removed: ${n - 1} law change${n - 1 === 1 ? "" : "s"} remain` : "epoch removed: one regime");
            }
            else {
                setEpoch(l);
                say(`epoch at t ${Math.round(l.spec.epoch?.t ?? 0)}s: laws change there`);
            }
            wf.clear();
            return;
        }
        if (!l.spec.epoch) {
            say("press EPOCH first (it strikes at the scrub time)");
            return;
        }
        if (id === "epoch:add") {
            const why = addEpoch(l);
            if (why)
                say(why);
            else {
                const n = epochsOf(l.spec).length;
                say(`change ${n} at t ${Math.round(l.spec.later?.[n - 2]?.t ?? 0)}s: ${n + 1} regimes now (THEN knobs edit the one the scrub time is in)`);
            }
            wf.clear();
            return;
        }
        if (id === "epoch:front") {
            if (!trial && l.spec.later && l.spec.later.length > 0) {
                say("a front stands alone: remove the later changes first");
                return;
            }
            if (trial)
                stepFront(l);
            else
                cycleFront(l);
            const f = l.spec.epoch.front;
            say(f ? `front from (${Math.round(f.x)},${Math.round(f.y)}) at ×${+(f.speed / l.spec.rootSpeed).toFixed(2)} root` : "no front: the change is simultaneous");
            wf.clear();
            return;
        }
        if (id === "epoch:origin") {
            say(moveFront(l) ? `front origin → probe (${Math.round(l.probe[0])},${Math.round(l.probe[1])})` : "press FRONT first");
            return;
        }
        const knob = id.slice(6);
        if (!EPOCH_KNOBS.includes(knob))
            return;
        const idx = epochIndex(l), many = (l.spec.later?.length ?? 0) > 0;
        cycleEpoch(l, knob, idx);
        const ep = epochsOf(l.spec)[idx], P = ep.post, w = many ? `after change ${idx + 1}` : "after the epoch";
        say(knob === "dim" ? `${w}: D${P.dim}` : knob === "gauss" ? `${w}: ${P.gauss}`
            : knob === "loss" ? `${w}: loss ${P.loss}` : knob === "noise" ? `${w}: noise ${P.noise}`
                : knob === "spread" ? `${w}: flux ${P.spread === undefined ? "follows dim and gauss" : `r^-${P.spread}`}`
                    : knob === "lossPow" ? `${w}: absorption ${P.lossPow === undefined ? "additive" : `length exponent ${P.lossPow}`}`
                        : knob === "noisePow" ? `${w}: fade ${P.noisePow === undefined ? "additive" : `length exponent ${P.noisePow}`}`
                            : `join${many ? ` ${idx + 1}` : ""}: ${ep.join}-continuous`);
    }
    function lawStep(k) {
        const l = lab;
        if (trial && inAfter()) {
            say("the first regime is measured: only THEN·DIM, THEN·GAUSS and JOIN are knobs");
            return;
        }
        if (trial?.guess) {
            if (k === "path" || k === "spread" || k === "lossPow" || k === "limit" || k === "noisePow") {
                say(`${LAW_TITLE[k]} is fixed in this trial`);
                return;
            }
            trial.guess = nextLaw(trial.guess, k);
            say(`guess: ${LAW_TITLE[k]} → ${lawValue(k, trial.guess).toLowerCase()}`);
            return;
        }
        const next = cycleLaw(l, k);
        wf.clear();
        say(`${LAW_TITLE[k]} → ${lawValue(k, next).toLowerCase()}`);
    }
    function place(p) {
        const l = lab;
        ledSel = null;
        ledJump = true;
        if (l.tool === "select") {
            const hit = hitTest(l, p);
            l.sel = hit;
            if (hit)
                drag = hit;
            else {
                moveSel(l, { kind: "probe", id: "probe" }, p);
                l.sel = { kind: "probe", id: "probe" };
            }
        }
        else if (l.tool === "erase") {
            const hit = hitTest(l, p);
            if (hit && hit.kind !== "probe")
                removeSel(l, hit);
            else
                say("nothing to erase");
        }
        else if (l.tool === "relay") {
            const hit = hitTest(l, p);
            if (hit?.kind === "emitter") {
                l.sel = hit;
                say(`relay source ${hit.id}: click empty space to place`);
            }
            else if (l.sel?.kind !== "emitter")
                say("click a source emitter first");
            else {
                const id = addRelay(l, p, l.sel.id);
                if (id) {
                    l.sel = { kind: "emitter", id };
                    l.tool = "select";
                }
                else
                    say("emitter limit reached");
            }
        }
        else if (l.tool === "loop") {
            const hit = hitTest(l, p);
            if (hit?.kind !== "emitter") {
                loopFrom = null;
                say("loop cancelled: click an emitter");
            }
            else if (loopFrom === null) {
                loopFrom = hit.id;
                l.sel = hit;
                say(`tap ${hit.id}: now click the emitter that re-emits it (same one = self-echo)`);
            }
            else {
                const src = loopFrom;
                loopFrom = null;
                if (addFeedback(l, src, hit.id)) {
                    l.sel = hit;
                    l.tool = "select";
                    wf.clear();
                    say(`${hit.id} re-emits ${src}  (Q/W gain · E/R delay)`);
                }
            }
        }
        else if (l.tool === "emit") {
            const id = addEmitter(l, p);
            if (id)
                l.sel = { kind: "emitter", id };
            else
                say("emitter limit reached");
            l.tool = "select";
        }
        else {
            const id = addDomain(l, l.tool, p);
            if (id) {
                l.sel = { kind: "domain", id };
                l.tool = "select";
            }
            else
                say(l.tool === "micro" ? "place MICRO inside a domain" : "domain limit reached");
        }
    }
    /** slice view: a point of the square maps to the two shown axes; the held axes do not move */
    function sliceMove(l, p) {
        const pl = planeOf(l), [aLo, aHi] = rangeOf(pl[0]), [bLo, bHi] = rangeOf(pl[1]);
        setProbeOn(l, pl, aLo + (p[0] / SIZE) * (aHi - aLo), bLo + (p[1] / SIZE) * (bHi - bLo));
    }
    function setT(px) {
        const l = lab;
        const f = Math.min(1, Math.max(0, (px - geo.trackX0) / (geo.trackX1 - geo.trackX0)));
        l.t = f * TMAX;
    }
    // ---------- drawing ----------
    function drawWorld(c, l, now) {
        const { x0, y0, s } = geo;
        const X = (x) => x0 + x * s, Y = (y) => y0 + y * s;
        c.save();
        c.beginPath();
        c.rect(x0, y0, SIZE * s, SIZE * s);
        c.clip();
        c.fillStyle = "#070a12";
        c.fillRect(x0, y0, SIZE * s, SIZE * s);
        c.strokeStyle = "rgba(255,255,255,0.045)";
        for (let k = 0; k <= SIZE; k += 10) {
            c.beginPath();
            c.moveTo(X(k), Y(0));
            c.lineTo(X(k), Y(SIZE));
            c.stroke();
            c.beginPath();
            c.moveTo(X(0), Y(k));
            c.lineTo(X(SIZE), Y(k));
            c.stroke();
        }
        // heat (causal landscape)
        if (l.heat) {
            const f = l.heat.field, e = l.spec.emitters.find((q) => q.id === l.heat?.emitter);
            if (e) {
                const hue = e.hue, launch = l.tree.toRootTime(e.domain, l.heat.launchLocal);
                const cs = (SIZE * s) / f.n;
                for (let j = 0; j < f.n; j++)
                    for (let i = 0; i < f.n; i++) {
                        const arr = f.values[j * f.n + i], tt = arr - launch;
                        const band = Math.floor(tt / 2) % 2 === 0;
                        const front = Math.abs(arr - l.t) < 0.6;
                        c.fillStyle = front ? hsl(hue, 90, 72, 0.7) : arr <= l.t ? hsl(hue, 70, band ? 40 : 30, 0.34) : hsl(hue, 40, band ? 30 : 22, 0.14);
                        c.fillRect(x0 + i * cs, y0 + j * cs, cs + 0.5, cs + 0.5);
                    }
            }
        }
        // domains
        for (const d of l.tree.domains()) {
            const def = l.spec.domains.find((q) => q.id === d.id);
            const rate = l.tree.rateToRoot(d, l.t);
            const cx = X(d.centerRoot[0]), cy = Y(d.centerRoot[1]), r = d.radiusRoot * s;
            const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
            if (d.shear) {
                g.addColorStop(0, "rgba(160,90,255,0.32)");
                g.addColorStop(1, "rgba(160,90,255,0.03)");
            }
            else {
                const a = Math.min(0.3, 0.05 + 0.04 * rate);
                g.addColorStop(0, `rgba(80,220,255,${a})`);
                g.addColorStop(1, `rgba(80,220,255,${a * 0.4})`);
            }
            c.beginPath();
            c.arc(cx, cy, r, 0, Math.PI * 2);
            c.fillStyle = g;
            c.fill();
            c.strokeStyle = d.shear ? "rgba(160,90,255,0.6)" : "rgba(80,220,255,0.6)";
            c.setLineDash([4, 4]);
            c.stroke();
            c.setLineDash([]);
            text(c, d.shear ? `${d.id} ·shear` : `${d.id} ×${rate.toFixed(2)}${def && def.changes.length ? " ⟲" : ""}`, cx, cy - r - 7, 10, d.shear ? "rgba(190,150,255,0.9)" : "rgba(130,230,255,0.9)", "center");
        }
        // the epoch front: the origin, and the ring beyond which the new laws already rule
        const fr = l.spec.epoch?.front;
        if (l.spec.epoch && fr) {
            const fx = X(fr.x), fy = Y(fr.y), age = l.t - l.spec.epoch.t, rr = age > 0 ? fr.speed * age * s : 0;
            c.strokeStyle = "rgba(255,180,84,0.9)";
            c.beginPath();
            c.arc(fx, fy, 2 * s, 0, Math.PI * 2);
            c.stroke();
            c.beginPath();
            c.moveTo(fx - 3 * s, fy);
            c.lineTo(fx + 3 * s, fy);
            c.moveTo(fx, fy - 3 * s);
            c.lineTo(fx, fy + 3 * s);
            c.stroke();
            if (rr > 0) {
                c.fillStyle = "rgba(255,180,84,0.06)";
                c.beginPath();
                c.arc(fx, fy, rr, 0, Math.PI * 2);
                c.fill();
                c.setLineDash([6, 4]);
                c.beginPath();
                c.arc(fx, fy, rr, 0, Math.PI * 2);
                c.stroke();
                c.setLineDash([]);
            }
            text(c, `Δ t${Math.round(l.spec.epoch.t)}`, fx, fy + 5 * s, 10, "rgba(255,200,120,0.95)", "center", "700");
        }
        // the arrival front: its origin, the ring the new arrival laws have reached, and (after a revert) the ring the undo has reached
        const afr = l.spec.arrive?.front;
        if (l.spec.arrive && afr) {
            const a0 = l.spec.arrive, fx = X(afr.x), fy = Y(afr.y);
            c.strokeStyle = "rgba(90,220,255,0.95)";
            c.beginPath();
            c.arc(fx, fy, 2 * s, 0, Math.PI * 2);
            c.stroke();
            c.beginPath();
            c.moveTo(fx - 3 * s, fy);
            c.lineTo(fx + 3 * s, fy);
            c.moveTo(fx, fy - 3 * s);
            c.lineTo(fx, fy + 3 * s);
            c.stroke();
            const ring = (age, dash) => {
                if (age <= 0)
                    return;
                const rr = afr.speed * age * s;
                c.setLineDash(dash);
                c.beginPath();
                c.arc(fx, fy, rr, 0, Math.PI * 2);
                c.stroke();
                c.setLineDash([]);
            };
            const strike = l.t - a0.t, undo = a0.until === undefined ? 0 : l.t - a0.until;
            if (strike > 0) {
                c.fillStyle = "rgba(90,220,255,0.05)";
                c.beginPath();
                c.arc(fx, fy, afr.speed * strike * s, 0, Math.PI * 2);
                c.fill();
            }
            ring(strike, [6, 4]);
            ring(undo, [2, 3]);
            text(c, `Δ ARR t${Math.round(a0.t)}`, fx, fy + 5 * s, 10, "rgba(130,230,255,0.95)", "center", "700");
        }
        // wavefronts
        const used = new Set();
        const bent = isBent(l);
        for (const em of emissionsUpTo(l, l.t, 3)) {
            const age = l.t - em.launchRoot;
            if (age < 0 || age > 45)
                continue;
            const key = `${l.rev}|${em.emitter}|${em.k}`;
            used.add(key);
            const f = bent ? fieldOf(l, em) : null;
            if (f) {
                // bent law: the true wavefront is the level set arrival == now of the Fermat field
                c.beginPath();
                for (const sg of contour(f, [0, 0], [SIZE, SIZE], l.t)) {
                    c.moveTo(X(sg[0]), Y(sg[1]));
                    c.lineTo(X(sg[2]), Y(sg[3]));
                }
                c.strokeStyle = hsl(em.hue, 80, 62, Math.max(0.1, 0.75 - age / 55) * Math.min(1, 0.3 + 0.7 * (em.amp ?? 1)));
                c.lineWidth = 1.5;
                c.stroke();
                continue;
            }
            let c0 = wf.get(key);
            const off = Math.abs(em.pos[2] ?? 0) > 1e-9; // emitter hovering off the plane: draw the shell's section
            if (!c0 || Math.abs(l.t - c0.t) >= (off ? 0.5 : 0.12)) {
                c0 = {
                    t: l.t,
                    poly: off ? (age > 25 ? null : sliceWavefront(l.tree, { domain: em.domain, pos: em.pos }, em.launchLocal, l.t, 24, 170))
                        : wavefront(l.tree, { domain: em.domain, pos: em.pos }, em.launchLocal, l.t, 48, 170, 1.5),
                };
                wf.set(key, c0);
            }
            if (!c0.poly)
                continue;
            c.beginPath();
            c0.poly.forEach((q, i) => (i === 0 ? c.moveTo(X(q[0]), Y(q[1])) : c.lineTo(X(q[0]), Y(q[1]))));
            c.closePath();
            c.strokeStyle = hsl(em.hue, 80, 62, Math.max(0.1, 0.75 - age / 55) * Math.min(1, 0.3 + 0.7 * (em.amp ?? 1)));
            c.lineWidth = 1.5;
            c.stroke();
        }
        c.lineWidth = 1;
        for (const k of wf.keys())
            if (!used.has(k))
                wf.delete(k);
        // relay links (cause -> effect)
        for (const e of l.spec.emitters) {
            if (!e.relay)
                continue;
            const src = l.spec.emitters.find((q) => q.id === e.relay?.from);
            if (!src)
                continue;
            const a = l.tree.toRootPos(src.domain, emitterPos(l, src)), b = l.tree.toRootPos(e.domain, emitterPos(l, e));
            c.setLineDash([2, 3]);
            c.strokeStyle = hsl(e.hue, 70, 65, 0.6);
            c.beginPath();
            c.moveTo(X(a[0]), Y(a[1]));
            c.lineTo(X(b[0]), Y(b[1]));
            c.stroke();
            c.setLineDash([]);
        }
        // feedback taps: from -> re-emitter, curved; a self-echo is a loop on the emitter
        for (const e of l.spec.emitters) {
            if (!e.fb)
                continue;
            const src = l.spec.emitters.find((q) => q.id === e.fb?.from);
            if (!src)
                continue;
            const a = l.tree.toRootPos(src.domain, emitterPos(l, src)), b = l.tree.toRootPos(e.domain, emitterPos(l, e));
            const g = e.fb.gain, col = g > 1.005 ? "#ff4d6d" : g > 0.995 ? "#ffb454" : "#7fdbca";
            c.strokeStyle = col;
            c.fillStyle = col;
            c.lineWidth = 1.4;
            c.setLineDash([5, 3]);
            let lx, ly;
            if (src === e) {
                const cx = X(a[0]) + 3.4 * s, cy = Y(a[1]) - 3.4 * s;
                c.beginPath();
                c.arc(cx, cy, 3 * s, 0, Math.PI * 2);
                c.stroke();
                lx = cx + 3.4 * s;
                ly = cy;
            }
            else {
                const ax = X(a[0]), ay = Y(a[1]), bx = X(b[0]), by = Y(b[1]);
                const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1;
                const qx = mx + (nx / nl) * 6 * s, qy = my + (ny / nl) * 6 * s;
                c.beginPath();
                c.moveTo(ax, ay);
                c.quadraticCurveTo(qx, qy, bx, by);
                c.stroke();
                c.setLineDash([]);
                const tx = bx - qx, ty = by - qy, tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl, hx = bx - ux * 2.2 * s, hy = by - uy * 2.2 * s;
                c.beginPath();
                c.moveTo(hx, hy);
                c.lineTo(hx - ux * 6 - uy * 3.5, hy - uy * 6 + ux * 3.5);
                c.lineTo(hx - ux * 6 + uy * 3.5, hy - uy * 6 - ux * 3.5);
                c.closePath();
                c.fill();
                lx = (ax + 2 * qx + bx) / 4;
                ly = (ay + 2 * qy + by) / 4;
            }
            c.setLineDash([]);
            c.lineWidth = 1;
            text(c, `×${g.toFixed(2)}`, lx, ly, 10, col, "center", "700");
        }
        // emitters
        for (const e of l.spec.emitters) {
            const hp = emitterPos(l, e), ez = hp[2] ?? 0, ew = hp[3] ?? 0;
            const p = l.tree.toRootPos(e.domain, hp), cx = X(p[0]), cy = Y(p[1]);
            if (l.spec.bulk && Math.abs(ez) > 1e-9) {
                const up = ez > 0, len = Math.min(16, Math.abs(ez) * 0.4) * s;
                c.strokeStyle = hsl(e.hue, 60, 65, 0.7);
                c.setLineDash([2, 2]);
                c.beginPath();
                c.moveTo(cx, cy);
                c.lineTo(cx, cy + (up ? -len : len));
                c.stroke();
                c.setLineDash([]);
                text(c, `z${up ? "+" : ""}${ez.toFixed(0)}${sliding(e) ? (e.vz === undefined ? "" : e.vz > 0 ? "↑" : "↓") : ""}`, cx + 4 * s, cy + (up ? -len : len), 9, hsl(e.hue, 80, 78), "left");
            }
            if (l.spec.bulk2 && Math.abs(ew) > 1e-9) {
                const right = ew > 0, len = Math.min(16, Math.abs(ew) * 0.4) * s;
                c.strokeStyle = hsl(e.hue, 60, 65, 0.7);
                c.setLineDash([2, 2]);
                c.beginPath();
                c.moveTo(cx, cy);
                c.lineTo(cx + (right ? len : -len), cy);
                c.stroke();
                c.setLineDash([]);
                text(c, `w${right ? "+" : ""}${ew.toFixed(0)}`, cx + (right ? len : -len), cy + 9, 9, hsl(e.hue, 80, 78), right ? "left" : "right");
            }
            if (traveling(e)) {
                const park = parkTime(l.spec, e), a0 = l.tree.toRootPos(e.domain, emitterPos(l, e, 0)), a1 = l.tree.toRootPos(e.domain, emitterPos(l, e, park));
                c.strokeStyle = hsl(e.hue, 60, 65, 0.4);
                c.setLineDash([1, 3]);
                c.beginPath();
                c.moveTo(X(a0[0]), Y(a0[1]));
                c.lineTo(X(a1[0]), Y(a1[1]));
                c.stroke();
                c.setLineDash([]);
                const hx = a1[0] - a0[0], hy = a1[1] - a0[1], hl = Math.hypot(hx, hy);
                if (hl > 1e-9 && l.tree.toLocalTime(e.domain, l.t) < park) {
                    const ux = hx / hl, uy = hy / hl, tx = cx + ux * 6 * s, ty = cy + uy * 6 * s;
                    c.strokeStyle = hsl(e.hue, 85, 75, 0.9);
                    c.lineWidth = 1.5;
                    c.beginPath();
                    c.moveTo(cx, cy);
                    c.lineTo(tx, ty);
                    c.moveTo(tx, ty);
                    c.lineTo(tx - (ux * 0.866 - uy * 0.5) * 2 * s, ty - (uy * 0.866 + ux * 0.5) * 2 * s);
                    c.moveTo(tx, ty);
                    c.lineTo(tx - (ux * 0.866 + uy * 0.5) * 2 * s, ty - (uy * 0.866 - ux * 0.5) * 2 * s);
                    c.stroke();
                    c.lineWidth = 1;
                    const cl = l.tree.speedAt(p, l.t), vr = moveSpeed(l, e);
                    if (vr > cl * (1 + 1e-9)) { // outrunning its own signal: the wavefronts pile up into a Mach cone
                        const ang = Math.asin(cl / vr);
                        c.strokeStyle = "rgba(255,180,84,0.7)";
                        for (const sg of [-1, 1]) {
                            const bx = -ux, by = -uy, th = sg * ang;
                            c.beginPath();
                            c.moveTo(cx, cy);
                            c.lineTo(cx + (bx * Math.cos(th) - by * Math.sin(th)) * 40 * s, cy + (bx * Math.sin(th) + by * Math.cos(th)) * 40 * s);
                            c.stroke();
                        }
                    }
                }
            }
            c.beginPath();
            c.arc(cx, cy, 2.2 * s, 0, Math.PI * 2);
            c.fillStyle = hsl(e.hue, 80, 60, 0.16);
            c.fill();
            c.beginPath();
            c.arc(cx, cy, 1.4 * s, 0, Math.PI * 2);
            c.fillStyle = hsl(e.hue, 85, 62);
            c.fill();
            if (e.relay) {
                c.strokeStyle = hsl(e.hue, 85, 70);
                c.strokeRect(cx - 1.9 * s, cy - 1.9 * s, 3.8 * s, 3.8 * s);
            }
            text(c, e.zeta !== undefined ? `${e.id}ζ` : e.id, cx, cy - 3.2 * s, 10, hsl(e.hue, 80, 78), "center", "700");
        }
        // probe
        const px = X(l.probe[0]), py = Y(l.probe[1]), pr = 1.8 * s;
        c.strokeStyle = "#fff";
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(px, py, pr, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(px - pr * 1.6, py);
        c.lineTo(px + pr * 1.6, py);
        c.moveTo(px, py - pr * 1.6);
        c.lineTo(px, py + pr * 1.6);
        c.stroke();
        c.lineWidth = 1;
        if (l.spec.bulk && Math.abs(l.probeZ) > 1e-9)
            text(c, `z${l.probeZ > 0 ? "+" : ""}${l.probeZ.toFixed(0)}`, px + pr * 2, py - pr * 1.6, 9, "#fff", "left");
        if (l.spec.bulk2 && Math.abs(l.probeW) > 1e-9)
            text(c, `w${l.probeW > 0 ? "+" : ""}${l.probeW.toFixed(0)}`, px + pr * 2, py + pr * 2.2, 9, "#fff", "left");
        // selection ring
        if (l.sel) {
            let sp = null, sr = 3 * s;
            if (l.sel.kind === "probe")
                sp = l.probe;
            else if (l.sel.kind === "emitter") {
                const e = l.spec.emitters.find((q) => q.id === l.sel?.id);
                if (e)
                    sp = l.tree.toRootPos(e.domain, emitterPos(l, e));
            }
            else {
                const d = l.tree.domains().find((q) => q.id === l.sel?.id);
                if (d) {
                    sp = d.centerRoot;
                    sr = d.radiusRoot * s + 3;
                }
            }
            if (sp) {
                c.strokeStyle = `rgba(255,255,255,${0.55 + 0.25 * Math.sin(now / 200)})`;
                c.setLineDash([2, 3]);
                c.beginPath();
                c.arc(X(sp[0]), Y(sp[1]), l.sel.kind === "domain" ? sr : sr, 0, Math.PI * 2);
                c.stroke();
                c.setLineDash([]);
            }
        }
        c.restore();
        c.strokeStyle = "rgba(255,255,255,0.25)";
        c.strokeRect(x0 + 0.5, y0 + 0.5, SIZE * s - 1, SIZE * s - 1);
    }
    // ---------- spacetime: the probe's causal diagram ----------
    const SPAN = 60;
    function drawSpacetime(c, l) {
        const R = geo.st;
        const st = spacetime(l);
        const cone = l.sel?.kind === "emitter" ? causalCone(l, st, l.sel.id, l.t - 0.3 * SPAN) : null;
        const px = R.x + 40, pw = R.w - 52, py = R.y + 8, ph = R.h - 42;
        const tmin = l.t - 0.72 * SPAN;
        const X = (d) => px + (1 - d / st.dmax) * pw;
        const T = (t) => py + ph - ((t - tmin) / SPAN) * ph;
        const clipT = (t) => Math.min(py + ph, Math.max(py, T(t)));
        c.save();
        c.fillStyle = "#070a12";
        c.fillRect(R.x, R.y, R.w, R.h);
        c.beginPath();
        c.rect(R.x, R.y, R.w, R.h);
        c.clip();
        c.lineWidth = 1;
        for (let t = Math.ceil(tmin / 10) * 10; t < tmin + SPAN; t += 10) {
            const y = T(t);
            c.strokeStyle = "rgba(255,255,255,0.05)";
            c.beginPath();
            c.moveTo(px, y);
            c.lineTo(px + pw, y);
            c.stroke();
            text(c, `${t}s`, px - 6, y, 10, "rgba(180,200,220,0.5)", "right");
        }
        // emitter worldlines; ticks are the emitter's OWN clock beats seen in root time
        for (const e of l.spec.emitters) {
            const p = l.tree.toRootPos(e.domain, emitterPos(l, e));
            const d = Math.hypot(...p.map((x, i) => x - (probeSiteOf(l)[i] ?? 0)));
            const x = X(d);
            c.strokeStyle = hsl(e.hue, 60, 50, 0.22);
            c.beginPath();
            c.moveTo(x, py);
            c.lineTo(x, py + ph);
            c.stroke();
            text(c, e.id, x, py + ph + 12, 10, hsl(e.hue, 80, 75), "center", "700");
        }
        for (const ln of st.lines) {
            c.fillStyle = hsl(ln.hue, 80, 65, 0.9);
            c.fillRect(X(ln.dist) - 3, clipT(ln.launch) - 0.5, 6, 1.5);
        }
        // signals: dim whole path, bright the part already travelled
        const v0 = l.spec.rootSpeed;
        const byKey = new Map(st.lines.map((q) => [`${q.emitter}|${q.k}`, q]));
        c.setLineDash([2, 3]);
        c.lineWidth = 1;
        c.strokeStyle = "rgba(255,255,255,0.35)";
        for (const ln of st.lines) {
            const cause = ln.cause ? byKey.get(ln.cause) : undefined;
            if (!cause)
                continue;
            c.beginPath();
            c.moveTo(X(cause.dist), T(cause.launch));
            c.lineTo(X(ln.dist), T(ln.launch));
            c.stroke();
        }
        c.setLineDash([]);
        c.strokeStyle = "#ff4d6d";
        c.lineWidth = 2;
        for (const k of st.cuts) {
            const cx = X(k.dist), cy = T(k.launch);
            if (cy < py || cy > py + ph)
                continue;
            c.beginPath();
            c.moveTo(cx - 5, cy - 5);
            c.lineTo(cx + 5, cy + 5);
            c.moveTo(cx + 5, cy - 5);
            c.lineTo(cx - 5, cy + 5);
            c.stroke();
        }
        c.lineWidth = 1;
        if (cone) {
            // ideal light cone of the selected pulse (the true classification below uses the real medium)
            const o = cone.origin, ox = X(o.dist), oy = T(o.launch);
            const reachD = Math.max(0, (tmin + SPAN - o.launch)) * v0, reachP = Math.max(0, o.launch - tmin) * v0;
            c.setLineDash([3, 4]);
            c.lineWidth = 1;
            c.strokeStyle = "rgba(127,219,202,0.5)";
            for (const sgn of [-1, 1]) {
                c.beginPath();
                c.moveTo(ox, oy);
                c.lineTo(X(o.dist + sgn * reachD), T(tmin + SPAN));
                c.stroke();
            }
            c.strokeStyle = "rgba(255,180,84,0.5)";
            for (const sgn of [-1, 1]) {
                c.beginPath();
                c.moveTo(ox, oy);
                c.lineTo(X(o.dist + sgn * reachP), T(tmin));
                c.stroke();
            }
            c.setLineDash([]);
        }
        for (const ln of st.lines) {
            const rel = cone?.rel.get(ln);
            c.globalAlpha = (rel === "independent" ? 0.3 : 1) * Math.min(1, 0.35 + 0.65 * ln.amp);
            const x0 = X(ln.dist), y0 = T(ln.launch), x1 = X(0), y1 = T(ln.arrival);
            c.strokeStyle = hsl(ln.hue, 70, 55, 0.22);
            c.lineWidth = 1;
            c.beginPath();
            c.moveTo(x0, y0);
            c.lineTo(x1, y1);
            c.stroke();
            const f = ln.arrival > ln.launch ? Math.min(1, Math.max(0, (l.t - ln.launch) / (ln.arrival - ln.launch))) : 1;
            if (f > 0) {
                c.strokeStyle = hsl(ln.hue, 85, 65, 0.9);
                c.lineWidth = 1.6;
                c.beginPath();
                c.moveTo(x0, y0);
                c.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
                c.stroke();
            }
            if (ln.heard) {
                c.beginPath();
                c.arc(x1, y1, 4, 0, Math.PI * 2);
                c.fillStyle = hsl(ln.hue, 80, 60);
                c.fill();
                if (ln.inverted) {
                    c.lineWidth = 2;
                    c.strokeStyle = "#ff4d6d";
                    c.stroke();
                }
            }
            c.globalAlpha = 1;
            if (cone?.caused.has(ln)) {
                c.strokeStyle = "#7fdbca";
                c.lineWidth = 2;
                c.beginPath();
                c.arc(x0, clipT(ln.launch), 7, 0, Math.PI * 2);
                c.stroke();
                c.lineWidth = 1;
            }
            if (rel === "future" || rel === "past") {
                const mx = x0, my = clipT(ln.launch), up = rel === "future";
                c.fillStyle = up ? "#7fdbca" : "#ffb454";
                c.beginPath();
                c.moveTo(mx, my + (up ? -9 : 9));
                c.lineTo(mx - 5, my + (up ? -1 : 1));
                c.lineTo(mx + 5, my + (up ? -1 : 1));
                c.closePath();
                c.fill();
            }
        }
        if (cone) {
            const o = cone.origin;
            c.strokeStyle = "#fff";
            c.lineWidth = 3;
            c.beginPath();
            c.moveTo(X(o.dist), T(o.launch));
            c.lineTo(X(0), T(o.arrival));
            c.stroke();
            c.beginPath();
            c.arc(X(o.dist), T(o.launch), 5, 0, Math.PI * 2);
            c.fillStyle = "#fff";
            c.fill();
        }
        c.lineWidth = 1;
        // lawful light line (uniform medium) and the probe's actual causal horizon
        const v = l.spec.rootSpeed;
        c.setLineDash([5, 5]);
        c.strokeStyle = "rgba(255,255,255,0.4)";
        c.beginPath();
        c.moveTo(X(0), T(l.t));
        c.lineTo(X(st.dmax), T(l.t - st.dmax / v));
        c.stroke();
        c.setLineDash([]);
        if (st.horizon.length > 0) {
            c.strokeStyle = "#ffffff";
            c.lineWidth = 2;
            c.beginPath();
            st.horizon.forEach((h, i) => (i === 0 ? c.moveTo(X(h.dist), T(h.launch)) : c.lineTo(X(h.dist), T(h.launch))));
            c.stroke();
            c.lineWidth = 1;
            for (const h of st.horizon) {
                c.beginPath();
                c.arc(X(h.dist), T(h.launch), 3, 0, Math.PI * 2);
                c.fillStyle = "#fff";
                c.fill();
            }
        }
        c.strokeStyle = "rgba(127,219,202,0.85)";
        c.beginPath();
        c.moveTo(px, T(l.t));
        c.lineTo(px + pw, T(l.t));
        c.stroke();
        c.strokeStyle = "rgba(255,255,255,0.7)";
        c.beginPath();
        c.moveTo(X(0), py);
        c.lineTo(X(0), py + ph);
        c.stroke();
        text(c, "NOW", px + pw - 4, T(l.t) - 8, 10, "#7fdbca", "right", "700");
        text(c, "PROBE", X(0) - 4, py + 8, 10, "#fff", "right", "700");
        text(c, `SPACETIME · inversions ${st.inversions}`, px + pw - 4, py + 22, 11, st.inversions > 0 ? "#ff4d6d" : "rgba(127,219,202,0.95)", "right", "700");
        if (cone) {
            text(c, `${cone.origin.emitter} pulse ${cone.origin.k} · ▲ future ${cone.future} · ▼ past ${cone.past} · independent ${cone.independent}${cone.caused.size > 0 ? ` · caused ${cone.caused.size}` : ""}`, px + pw - 4, py + 36, 11, "#ffffff", "right", "700");
        }
        else
            text(c, "select an emitter in the inset → its causal cone", px + pw - 4, py + 36, 10, "rgba(180,200,220,0.6)", "right");
        const dep = l.spec.bulk && l.sel?.kind === "emitter" ? apparentDepth(l, l.sel.id) : null;
        if (dep) {
            text(c, `bulk · ${dep.emitter}: apparent depth ${dep.apparent.toFixed(1)} · actual ${dep.actual.toFixed(1)} (flat-medium estimate)`, px + pw - 4, py + 50, 10, "#ffb454", "right");
        }
        const cap = R.w < 640 ? "dashed: lawful light · white: causal horizon · red: out of order"
            : "distance from probe ← · time ↑ · dashed: lawful light line · white: causal horizon · red: heard out of order";
        text(c, cap, px + pw, py + ph + 28, 9, "rgba(180,200,220,0.55)", "right");
        c.restore();
        c.strokeStyle = "rgba(255,255,255,0.25)";
        c.strokeRect(R.x + 0.5, R.y + 0.5, R.w - 1, R.h - 1);
    }
    function drawTrial(c, now) {
        if (!trial)
            return;
        const t = cur(), { x0, y0, s } = geo;
        const room = geo.w - (x0 + SIZE * s) - 16, side = !!hooks.rail && view === "map" && room >= 180;
        const wv = side ? Math.min(room, 360) : Math.min(SIZE * s - 12, 560), x = side ? x0 + SIZE * s + 8 : x0 + 6;
        c.font = `400 10px ${FONT}`;
        // the brief wraps to at most 3 lines inside the panel and ends in an ellipsis rather than overflowing it
        const lines = wrapLines((q) => c.measureText(q).width, t.briefFor ? t.briefFor(trial.seed) : t.brief, wv - 20, side ? 28 : 3);
        const hh = 38 + 12 * lines.length + (side ? 36 : 0), y = side ? y0 : y0 + SIZE * s - hh - 6;
        const cleared = trial.done || (!custom && pinSeed === null && (hooks.cleared?.().includes(t.id) ?? false)) || (shelfIdx !== null && (hooks.cleared?.().includes(shelf()[shelfIdx].id) ?? false));
        c.fillStyle = "rgba(3,5,9,0.88)";
        c.fillRect(x, y, wv, hh);
        const col = trial.done ? "#7fdbca" : "#ffb454";
        c.strokeStyle = col;
        c.strokeRect(x + 0.5, y + 0.5, wv - 1, hh - 1);
        text(c, `${shelfIdx !== null ? `SHELF ${shelfIdx + 1}/${shelf().length}` : custom ? "SHARED TRIAL" : `TRIAL ${trial.idx + 1}/${TRIALS.length}`} · ${t.name.toUpperCase()}${cleared ? "  ✓" : ""}`, x + 10, y + 14, 12, col, "left", "700", wv - 20);
        lines.forEach((ln, i) => text(c, ln, x + 10, y + 29 + i * 12, 10, "rgba(220,230,245,0.9)"));
        const st = trial.done ? (shelfIdx !== null ? "✓ CLEARED · Tab: next shelf trial" : custom ? "✓ CLEARED · Tab: built-in trials" : pinSeed !== null && hooks.dailyText ? "✓ CLEARED · SHARE copies the result" : "✓ CLEARED · Tab: next trial") : trial.res.status;
        c.font = `700 10px ${FONT}`;
        const said = side ? wrapLines((q) => c.measureText(q).width, st, wv - 20, 4) : [st];
        said.forEach((ln, i) => text(c, ln, x + 10, y + hh - 9 - (said.length - 1 - i) * 12, 10, trial?.res.ok ? "#7fdbca" : "#ff7a90", "left", "700", wv - 20));
        if (!trial.done && trial.held > 0) {
            c.fillStyle = "#7fdbca";
            c.fillRect(x, y + hh - 3, wv * Math.min(1, trial.held / HOLD), 2);
        }
        void now;
    }
    /** the five-probe array and where it thinks the selected emitter is */
    function drawArray(c, l) {
        const who = l.sel?.kind === "emitter" ? l.sel.id : trial && cur().id === "sightline" ? "E" : null;
        if (!who || view !== "map")
            return;
        const tri = triangulate(l, who);
        const { x0, y0, s } = geo, X = (x) => x0 + x * s, Y = (y) => y0 + y * s;
        const sites = tri?.sites ?? triSites(l);
        c.strokeStyle = "rgba(255,255,255,0.4)";
        c.lineWidth = 1;
        for (const q of sites)
            c.strokeRect(X(q[0]) - 3, Y(q[1]) - 3, 6, 6);
        if (!tri)
            return;
        const col = tri.verdict === "flat" ? "#7fdbca" : "#ffb454";
        const ex = X(tri.fix.x), ey = Y(tri.fix.y), p = l.tree.toRootPos(l.spec.emitters.find((q) => q.id === tri.emitter)?.domain ?? "root", emitterPos(l, l.spec.emitters.find((q) => q.id === tri.emitter)));
        c.strokeStyle = col;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(ex - 5, ey - 5);
        c.lineTo(ex + 5, ey + 5);
        c.moveTo(ex + 5, ey - 5);
        c.lineTo(ex - 5, ey + 5);
        c.stroke();
        if (tri.verdict === "warped") {
            c.setLineDash([3, 3]);
            c.beginPath();
            c.moveTo(ex, ey);
            c.lineTo(X(p[0]), Y(p[1]));
            c.stroke();
            c.setLineDash([]);
        }
        c.lineWidth = 1;
    }
    function drawForge(c, l) {
        const g = fg.goal;
        if (!g || trial)
            return;
        const { x0, y0, s } = geo;
        const wv = Math.min(SIZE * s - 12, 560), x = x0 + 6, hh = 48, y = y0 + SIZE * s - hh - 6;
        const res = forgeJudge(l);
        c.fillStyle = "rgba(3,5,9,0.88)";
        c.fillRect(x, y, wv, hh);
        c.strokeStyle = "#a05aff";
        c.strokeRect(x + 0.5, y + 0.5, wv - 1, hh - 1);
        const step = fg.start ? "2/2 REPAIR it, then SEAL: the link is copied" : "1/2 BREAK the world so it fails, then SEAL";
        text(c, `FORGE · ${goalTitle(g.kind).toUpperCase()}${g.target ? ` · ${g.target}` : ""}${fg.free ? " · FREE PATH" : ""} · ${step}`, x + 10, y + 14, 10, "#c9a8ff", "left", "700");
        text(c, `${res.ok ? "✓ passes" : "✗ fails"} · ${res.status}`, x + 10, y + 32, 10, res.ok ? "#7fdbca" : "#ff7a90", "left", "700");
    }
    /** Slice view: the same world seen through two chosen axes, everything else held at the probe. */
    function drawSlice(c, l) {
        if (view === "sl" && hiddenAxes(l.spec) === 0)
            view = "map";
        const pl = planeOf(l), sl = sliceOf(l, pl);
        const { x0, y0, s } = geo;
        const [aLo, aHi] = rangeOf(pl[0]), [bLo, bHi] = rangeOf(pl[1]);
        const X = (a) => x0 + ((a - aLo) / (aHi - aLo)) * SIZE * s, Y = (b) => y0 + ((b - bLo) / (bHi - bLo)) * SIZE * s;
        const ka = (SIZE * s) / (aHi - aLo), kb = (SIZE * s) / (bHi - bLo);
        c.save();
        c.beginPath();
        c.rect(x0, y0, SIZE * s, SIZE * s);
        c.clip();
        c.fillStyle = "#070a12";
        c.fillRect(x0, y0, SIZE * s, SIZE * s);
        c.strokeStyle = "rgba(255,255,255,0.045)";
        for (let k = 0; k <= 10; k++) {
            const gx = x0 + (k / 10) * SIZE * s, gy = y0 + (k / 10) * SIZE * s;
            c.beginPath();
            c.moveTo(gx, y0);
            c.lineTo(gx, y0 + SIZE * s);
            c.stroke();
            c.beginPath();
            c.moveTo(x0, gy);
            c.lineTo(x0 + SIZE * s, gy);
            c.stroke();
        }
        // axis zero lines for hidden axes: the slice the plane-bound observer lives in
        c.strokeStyle = "rgba(255,180,84,0.35)";
        c.setLineDash([3, 4]);
        if (pl[0] === "z" || pl[0] === "w") {
            c.beginPath();
            c.moveTo(X(0), y0);
            c.lineTo(X(0), y0 + SIZE * s);
            c.stroke();
        }
        if (pl[1] === "z" || pl[1] === "w") {
            c.beginPath();
            c.moveTo(x0, Y(0));
            c.lineTo(x0 + SIZE * s, Y(0));
            c.stroke();
        }
        c.setLineDash([]);
        for (const d of sl.domains) {
            const cx = X(d.a), cy = Y(d.b);
            c.beginPath();
            c.ellipse(cx, cy, d.r * ka, d.r * kb, 0, 0, Math.PI * 2);
            c.fillStyle = d.shear ? "rgba(160,90,255,0.16)" : "rgba(80,220,255,0.12)";
            c.fill();
            c.strokeStyle = d.shear ? "rgba(160,90,255,0.6)" : "rgba(80,220,255,0.6)";
            c.setLineDash([4, 4]);
            c.stroke();
            c.setLineDash([]);
            text(c, d.id, cx, cy - d.r * kb - 7, 10, d.shear ? "rgba(190,150,255,0.9)" : "rgba(130,230,255,0.9)", "center");
        }
        for (const e of sl.emitters) {
            const cx = X(e.a), cy = Y(e.b), alpha = e.onSlice ? 1 : Math.max(0.3, 1 - e.off / 40);
            c.beginPath();
            c.arc(cx, cy, 2.2 * s, 0, Math.PI * 2);
            c.fillStyle = hsl(e.hue, 80, 60, 0.16 * alpha);
            c.fill();
            c.beginPath();
            c.arc(cx, cy, 1.4 * s, 0, Math.PI * 2);
            if (e.onSlice) {
                c.fillStyle = hsl(e.hue, 85, 62);
                c.fill();
            }
            else {
                c.strokeStyle = hsl(e.hue, 85, 62, alpha);
                c.lineWidth = 1.5;
                c.stroke();
                c.lineWidth = 1;
            }
            text(c, e.onSlice ? e.id : `${e.id} off ${e.off.toFixed(0)}`, cx, cy - 3.2 * s, 10, hsl(e.hue, 80, 78, alpha), "center", "700");
        }
        const px = X(sl.probe.a), py = Y(sl.probe.b), pr = 1.8 * s;
        c.strokeStyle = "#fff";
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(px, py, pr, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(px - pr * 1.6, py);
        c.lineTo(px + pr * 1.6, py);
        c.moveTo(px, py - pr * 1.6);
        c.lineTo(px, py + pr * 1.6);
        c.stroke();
        c.lineWidth = 1;
        c.restore();
        c.strokeStyle = "rgba(255,255,255,0.25)";
        c.strokeRect(x0 + 0.5, y0 + 0.5, SIZE * s - 1, SIZE * s - 1);
        const held = Object.entries(sl.held).map(([k, v]) => `${k}=${v.toFixed(0)}`).join(" ");
        text(c, `SLICE ${pl.join("").toUpperCase()} · held at probe: ${held} · drag to move the probe · S plane`, x0 + 6, y0 + SIZE * s - 10, 10, "rgba(255,180,84,0.9)", "left", "400", SIZE * s - 12);
        text(c, pl[0].toUpperCase(), x0 + SIZE * s - 8, y0 + 10, 11, "rgba(180,200,220,0.7)", "right", "700");
        text(c, pl[1].toUpperCase(), x0 + 8, y0 + 10, 11, "rgba(180,200,220,0.7)", "left", "700");
    }
    function drawToolbar(c, l) {
        if (btns[0]?.id.startsWith("stage:")) {
            const hint = { build: "Place sources and regions.", laws: "Set the physics.", change: "Change a law mid-run.", observe: "See what arrives, and where.", test: "Pin A, change one thing, see effects." };
            text(c, hint[stage], 8, 98, 10, "rgba(180,200,220,0.7)");
        }
        for (const b of btns) {
            const isLaw = b.id.startsWith("law:");
            const bent = isLaw && !lawIsDefault(b.id.slice(4), shown(l));
            const on = b.id === `grp:${tbGroup}` || b.id === `stage:${stage}` || (b.id === "bulk" && !!l.spec.bulk) || (b.id === l.tool) || (b.id === "heat" && !!l.heat) || (b.id === "omap" && omap) || (b.id === "fork" && !!fork) || (b.id === "play" && l.playing);
            const col = bent ? "#ffb454" : "#7fdbca";
            c.fillStyle = bent ? "rgba(255,180,84,0.16)" : on ? "rgba(127,219,202,0.22)" : "rgba(255,255,255,0.05)";
            c.fillRect(b.x, b.y, b.w, b.h);
            c.strokeStyle = bent || on ? col : isLaw ? "rgba(160,90,255,0.45)" : "rgba(255,255,255,0.22)";
            c.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
            text(c, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 11, bent || on ? col : "#cfd8e3", "center", "700");
        }
    }
    function drawBottom(c, l, now) {
        const { w, botTop, trackX0, trackX1, trackY } = geo;
        c.fillStyle = "rgba(255,255,255,0.03)";
        c.fillRect(0, botTop, w, BOT_H);
        text(c, "TIME", 14, trackY, 10, "rgba(180,200,220,0.6)");
        c.fillStyle = "rgba(255,255,255,0.1)";
        c.fillRect(trackX0, trackY - 2, trackX1 - trackX0, 4);
        const kx = trackX0 + (l.t / TMAX) * (trackX1 - trackX0);
        c.fillStyle = "#7fdbca";
        c.fillRect(trackX0, trackY - 2, kx - trackX0, 4);
        c.beginPath();
        c.arc(kx, trackY, 8, 0, Math.PI * 2);
        c.fillStyle = "#e8f1ff";
        c.fill();
        // order strip: when, over all time, this probe hears events in the order they happened (filled a few samples per frame)
        if (!isBent(l)) {
            const key = `${l.rev}|${l.probe.join(",")}`;
            if (strip.lab !== l || strip.key !== key)
                strip = { lab: l, key, v: [] };
            for (let i = 0; i < 4 && strip.v.length < TMAX / 2; i++)
                strip.v.push(orderAt(l, strip.v.length * 2 + 1));
            const cw = (trackX1 - trackX0) / (TMAX / 2);
            strip.v.forEach((v, i) => {
                if (!v)
                    return;
                c.fillStyle = v === 1 ? "#7fdbca" : "#ff4d6d";
                c.fillRect(trackX0 + i * cw, trackY + 6, cw + 0.5, 4);
            });
        }
        // drift markers on the timeline
        for (const d of l.spec.domains)
            for (const [pt] of d.changes) {
                const rootT = l.tree.toRootTime(d.parent, pt);
                const mx = trackX0 + (rootT / TMAX) * (trackX1 - trackX0);
                c.fillStyle = "rgba(160,90,255,0.9)";
                c.fillRect(mx - 1, trackY - 8, 2, 16);
            }
        // law changes on the timeline (sandbox only: a trial may hide when its laws change); label = the dimension each change brings in
        // ONE timeline of the edits of reality: flux-side law changes (amber, labelled by the dimension they bring) and arrival-side edits (cyan, named once there are several; a revert is a closing tick and a bar)
        if (!trial)
            for (const ed of timelineOf(l.spec)) {
                const mx = trackX0 + (ed.t / TMAX) * (trackX1 - trackX0);
                if (ed.kind === "flux") {
                    c.fillStyle = "rgba(255,180,84,0.95)";
                    c.fillRect(mx - 1, trackY - 9, 2, 18);
                    text(c, ed.label, mx, trackY - 15, 9, "rgba(255,200,120,0.95)", "center", "700");
                }
                else {
                    c.fillStyle = "rgba(90,230,255,0.95)";
                    c.fillRect(mx - 1, trackY - 9, 2, 18);
                    text(c, ed.label, mx, trackY + 17, 9, "rgba(130,235,255,0.95)", "center", "700");
                    if (ed.until !== undefined) {
                        const ux = trackX0 + (ed.until / TMAX) * (trackX1 - trackX0);
                        c.fillRect(ux - 1, trackY - 9, 2, 18);
                        c.fillRect(mx, trackY - 9, ux - mx, 2);
                    }
                }
            }
        text(c, `t ${l.t.toFixed(1)}s`, trackX1, trackY + 16, 11, "#e8f1ff", "right", "700");
        const m = metrics(l);
        text(c, "PROBE", 14, botTop + 46, 10, "rgba(180,200,220,0.6)");
        text(c, `spread ${m.spread.toFixed(1)}s · inversions ${m.inversions} · heard ${m.heard}${l.pending > 0 ? ` · solving bent paths (${l.pending})` : ""}`, 64, botTop + 46, 12, "rgba(220,232,248,0.95)", "left", "400", w - 72);
        const heard = perceived(l).filter((p) => p.arrival >= l.t - 12).slice(-12);
        const byEmit = heard.slice().sort((a, b) => a.emission.launchRoot - b.emission.launchRoot);
        let maxRank = -1;
        heard.forEach((p, i) => {
            const rank = byEmit.indexOf(p) + 1, bad = rank - 1 < maxRank;
            maxRank = Math.max(maxRank, rank - 1);
            const cx = 24 + i * 30, cy = botTop + 92;
            c.beginPath();
            c.arc(cx, cy, 11, 0, Math.PI * 2);
            c.fillStyle = hsl(p.emission.hue, 70, 45, 0.9);
            c.fill();
            c.lineWidth = bad ? 3 : 1;
            c.strokeStyle = bad ? "#ff4d6d" : "rgba(255,255,255,0.4)";
            c.stroke();
            c.lineWidth = 1;
            text(c, String(rank), cx, cy + 1, 10, "#fff", "center", "700");
        });
        if (heard.length === 0)
            text(c, "probe has heard nothing yet — press PLAY or drag TIME", 14, botTop + 92, 11, "rgba(180,200,220,0.45)");
        // conservation audit of one emitter's latest pulse along the chord to the probe
        const au = auditEmitter(l);
        if (au) {
            const a = au.audit;
            const col = a.verdict === "conserved" ? "rgba(127,219,202,0.95)" : "#ff4d6d";
            text(c, `AUDIT`, 14, botTop + 66, 10, "rgba(180,200,220,0.6)");
            text(c, auditLine(au.emitter, a, w < 640), 64, botTop + 66, 11, col, "left", "400", w - 72);
        }
        if (hasFeedback(l)) {
            const fa = feedbackAudit(l), fr = feedbackOf(l).result, w0 = fa.worst;
            let msg, col;
            if (!w0) {
                msg = `no cycle · ${fr.pulses.length} echoes${fa.amplifier ? " · fan-out creates energy" : ""}`;
                col = fa.amplifier ? "#ffb454" : "rgba(127,219,202,0.95)";
            }
            else {
                const v = w0.verdict;
                const tail = v === "runaway" ? `RUNAWAY +${w0.rate.toFixed(3)}/s · doubles every ${(Math.LN2 / w0.rate).toFixed(1)}s`
                    : v === "zeno" ? `ZENO: round trip ${w0.minDelay.toFixed(3)}s · unbounded echoes`
                        : v === "marginal" ? "marginal · rings forever"
                            : `damped ${w0.rate.toFixed(3)}/s · halves every ${(Math.LN2 / -w0.rate).toFixed(1)}s`;
                msg = `${w0.path.join("→")} · round ${w0.minDelay.toFixed(1)}s · gain/round ${w0.gain.toFixed(2)} · ${tail}${fr.saturated ? " · SATURATED" : ""}${fr.truncated ? " · cascade capped" : ""}${fa.amplifier ? " · ✗ energy created" : ""}`;
                col = v === "damped" ? "rgba(127,219,202,0.95)" : v === "marginal" ? "#ffb454" : "#ff4d6d";
            }
            text(c, "LOOPS", 14, botTop + 110, 10, "rgba(180,200,220,0.6)");
            text(c, msg, 64, botTop + 110, 11, col, "left", "400", w - 72);
        }
        if (l.spec.epoch && (!trial || inAfter()) && !hasFeedback(l) && !l.spec.emitters.some((e) => e.zeta !== undefined)) {
            const lt = lawFit(l, undefined, true);
            if (lt) {
                text(c, "THEN", 14, botTop + 128, 10, "rgba(180,200,220,0.6)");
                text(c, lawsLine(lt, !!trial?.hidden, w < 640, true), 64, botTop + 128, 11, lt.consistent || trial?.hidden ? "rgba(255,200,120,0.9)" : "#ff4d6d", "left", "400", w - 72);
            }
        }
        {
            const lf = lawFit(l);
            if (lf) {
                const narrow = w < 640;
                text(c, "ECHO", 14, botTop + 166, 10, "rgba(180,200,220,0.6)");
                text(c, echoLine(lf, narrow), 64, botTop + 166, 11, "rgba(180,200,220,0.85)", "left", "400", w - 72);
                text(c, "LAWS", 14, botTop + 148, 10, "rgba(180,200,220,0.6)");
                text(c, lawsLine(lf, !!trial?.hidden, narrow), 64, botTop + 148, 11, lf.consistent || trial?.hidden ? "rgba(180,200,220,0.85)" : "#ff4d6d", "left", "400", w - 72);
            }
        }
        if (l.sel?.kind === "emitter") {
            const tr = triangulate(l);
            let msg = `${l.sel.id} · array of 5 · listening… needs two pulses heard by all five sites`, col = "rgba(180,200,220,0.7)";
            if (tr) {
                const f = tr.fix, rate = Number.isFinite(tr.rateEst) ? `×${tr.rateEst.toFixed(2)} (true ×${tr.rateTrue.toFixed(2)})` : "?";
                const sg = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
                const depth = tr.lift ? `height z ${sg(tr.lift.z)}${tr.lift.w === undefined ? "" : ` w ${sg(tr.lift.w)}`} (signs known: lifted arrays)` : f.depth > 0.5 ? `depth ${f.depth.toFixed(1)} (above or below: unknowable)` : "in the plane";
                if (tr.verdict === "flat") {
                    msg = `${tr.emitter} at (${f.x.toFixed(1)}, ${f.y.toFixed(1)}) ${depth} · fired t ${f.t0.toFixed(2)} · clock ${rate} · ✓ flat medium: trust it`;
                    col = "rgba(127,219,202,0.95)";
                }
                else {
                    msg = `${tr.emitter} ✗ WARPED medium: arrivals misfit ${f.residual.toFixed(3)}s · read (${f.x.toFixed(0)}, ${f.y.toFixed(0)}) is ${tr.errPos.toFixed(0)} off · do not trust`;
                    col = "#ffb454";
                }
            }
            if (tr?.bent && tr.bent.sites > 0)
                msg += ` · ${tr.bent.sites} of ${tr.bent.of} arrivals bent (model assumes straight)`;
            text(c, "TRI", 14, botTop + 184, 10, "rgba(180,200,220,0.6)");
            text(c, msg, 64, botTop + 184, 11, col, "left", "400", w - 72);
            const se = l.spec.emitters.find((q) => q.id === l.sel?.id);
            if (se && sliding(se)) {
                const d = tr?.drift, sg = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
                let sm = "SLIDE · listening… needs a signed hidden fix of two consecutive pulses", sc = "rgba(180,200,220,0.7)";
                if (d && tr) {
                    const speed = Math.hypot(d.vz, d.vw ?? 0) / l.spec.rootSpeed;
                    const plane = Math.abs(Math.abs(d.vz) - Math.abs(d.plane)) > 0.05 * Math.max(1, Math.abs(d.vz)) ? ` · plane array alone: depth ${sg(d.plane)}/s (sign lost)` : "";
                    sm = tr.verdict === "flat"
                        ? `slides z ${sg(d.vz)}${d.vw === undefined ? "" : ` w ${sg(d.vw)}`}/s (true ${sg(d.truthZ)}${d.truthW === undefined ? "" : ` ${sg(d.truthW)}`}) · ${speed.toFixed(2)}c${speed >= 1 ? " ✗ outruns its own signal" : ""}${plane}`
                        : "slide read refused: the medium is warped";
                    sc = tr.verdict === "flat" ? (speed >= 1 ? "#ffb454" : "rgba(127,219,202,0.95)") : "#ffb454";
                }
                // the free row under the probe strip, unless loops, relays, zeta or an epoch already use it
                const sy = botTop + (!l.spec.epoch && !hasFeedback(l) && !hasZeta(l) && !l.spec.emitters.some((q) => q.relay) ? 128 : 196);
                text(c, "SLIDE", 14, sy, 10, "rgba(180,200,220,0.6)");
                text(c, sm, 64, sy, 11, sc, "left", "400", w - 72);
            }
            if (se && traveling(se)) {
                const dp = dopplerOf(l, se.id), tk = tr?.track, sg = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
                const parked = l.tree.toLocalTime(se.domain, l.t) >= parkTime(l.spec, se);
                let mm = `${parked ? "parked at the edge" : `travels ${sg(se.vx ?? 0)},${sg(se.vy ?? 0)}/s ${(moveSpeed(l, se) / l.spec.rootSpeed).toFixed(2)}c`} · listening… needs two consecutive pulses heard here`, mc = "rgba(180,200,220,0.7)";
                if (dp) {
                    mm = `${parked ? "parked" : `${(moveSpeed(l, se) / l.spec.rootSpeed).toFixed(2)}c`} · ` + (dp.boom ? `✗ BOOM: pulse ${dp.k} heard before ${dp.k - 1}` : `hears period ×${dp.ratio.toFixed(2)} pitch ×${dp.pitch === null ? "∞" : dp.pitch.toFixed(2)}`)
                        + (dp.mach !== null ? ` · Mach cone ${Math.round((dp.mach * 180) / Math.PI)}°` : "")
                        + (tk && tr?.verdict === "flat" ? ` · array reads v ${sg(tk.vx)},${sg(tk.vy)} (true ${sg(tk.truthX)},${sg(tk.truthY)})` : "");
                    mc = dp.boom ? "#ffb454" : "rgba(127,219,202,0.95)";
                }
                const my = botTop + (!l.spec.epoch && !hasFeedback(l) && !hasZeta(l) && !l.spec.emitters.some((q) => q.relay) ? 128 : 196) + (sliding(se) ? 16 : 0);
                text(c, "MOVE", 14, my, 10, "rgba(180,200,220,0.6)");
                text(c, mm, 64, my, 11, mc, "left", "400", w - 72);
            }
        }
        if (l.spec.emitters.some((e) => e.relay) && !(hasFeedback(l) && hasZeta(l))) {
            const co = causalOrder(l), row = botTop + (hasFeedback(l) ? 128 : 110);
            const msg = co.pairs === 0 ? "no cause-effect pair heard yet"
                : co.reversed === 0 ? `✓ ${co.pairs} relay effects, each heard after its cause`
                    : `✗ ${co.reversed} of ${co.pairs} relay effects heard BEFORE their cause · worst lead ${co.worst.toFixed(1)}s`;
            text(c, "CAUSE", 14, row, 10, "rgba(180,200,220,0.6)");
            text(c, msg, 64, row, 11, co.reversed > 0 ? "#ff4d6d" : "rgba(127,219,202,0.95)", "left", "400", w - 72);
        }
        if (hasZeta(l)) {
            const zf = zetaFix(l);
            let msg = "", col = "rgba(180,200,220,0.7)";
            if (zf) {
                if (!zf.fix)
                    msg = `${zf.emitter}ζ listening… ${zf.heard}/5 consecutive pulses heard`;
                else {
                    const f = zf.fix, z = zf.identified ? `✓ zeros #${f.offset}–#${f.offset + zf.heard - 1}` : `✗ guessed #${f.offset}, truly #${zf.firstK}`;
                    const v = zf.verdict === "baseline" ? "arithmetic time kept" : zf.verdict === "bent" ? `bent ${(zf.deviation * 100).toFixed(1)}%` : zf.verdict === "broken" ? `BROKEN ${(zf.deviation * 100).toFixed(0)}%` : "ambiguous";
                    msg = `${zf.emitter}ζ ${z} · sender clock ×${zf.rateEst.toFixed(2)} (true ×${zf.rateTrue.toFixed(2)}) · residual ${f.residual.toFixed(3)}s · ${v}`;
                    col = zf.verdict === "baseline" && zf.identified ? "rgba(127,219,202,0.95)" : zf.verdict === "bent" ? "#ffb454" : "#ff4d6d";
                }
            }
            text(c, "FIX", 14, botTop + 128, 10, "rgba(180,200,220,0.6)");
            text(c, msg, 64, botTop + 128, 11, col, "left", "400", w - 72);
        }
        if (courtOpen && !trial?.hidden) {
            const j = court(l);
            c.fillStyle = "#0a0d13";
            c.fillRect(0, botTop + 56, w, 148);
            text(c, "COURT", 14, botTop + 66, 10, "rgba(180,200,220,0.6)");
            text(c, `${courtHeader(j)} · t ${j.t}s`, 64, botTop + 66, 11, j.clean ? "rgba(127,219,202,0.95)" : "#ff4d6d", "left", "700", w - 72);
            PRINCIPLES.forEach((id, i) => {
                const f = j.findings.find((q) => q.id === id);
                if (!f)
                    return;
                const y = botTop + 88 + i * 22;
                text(c, id.toUpperCase(), 14, y, 10, "rgba(180,200,220,0.6)");
                text(c, f.line, 64, y, 11, f.verdict === "violated" ? "#ff4d6d" : f.verdict === "permits" ? "#ffb454" : "rgba(127,219,202,0.95)", "left", "400", w - 72);
            });
        }
        let info = "Click the world to move the probe · keys 1-8 tools · Space play · ←/→ time · H heat · V view · K cut · B bulk · Z/I depth · L link · T M D X N G / ' ; \\ P laws · ` epoch · A court · select an emitter for TRI";
        if (l.sel?.kind === "domain") {
            const d = l.spec.domains.find((q) => q.id === l.sel?.id);
            if (d)
                info = `${d.id} · ${d.shearMin !== null ? "shear well" : "clock domain"} · size ${d.extent.toFixed(1)} · rate ${d.rate.toFixed(2)} · drifts ${d.changes.length}   [ ] size · - = rate · , . drift at t · C flatten clock · Del`;
        }
        else if (l.sel?.kind === "emitter") {
            const e = l.spec.emitters.find((q) => q.id === l.sel?.id);
            if (e && e.fb)
                info = `${e.id} · re-emits ${e.fb.from} +${e.fb.delay.toFixed(1)} ×${e.fb.gain.toFixed(2)}   Q/W gain · E/R delay · Y remove loop · K cut pulse · Del`;
            else if (e)
                info = e.relay
                    ? `${e.id} · relay of ${e.relay.from} +${e.relay.delay.toFixed(1)} (own clock) · in ${e.domain}   - = delay · K cut pulse · H heat · Del`
                    : e.zeta !== undefined ? `${e.id}ζ · pulses at the zeta zeros ×${e.zeta.toFixed(2)} (own clock) · in ${e.domain}   - = scale · J metronome · K cut pulse · H heat · Del`
                        : `${e.id} · period ${e.period.toFixed(1)} (own clock) · in ${e.domain}${l.spec.bulk ? ` · slide z ${e.vz ?? 0}${l.spec.bulk2 ? ` w ${e.vw ?? 0}` : ""}` : ""}   - = period${l.spec.bulk ? " · , . slide z" : ""}${l.spec.bulk2 ? " · < > slide w" : ""} · ( ) { } travel · J zeta beacon · K cut pulse · H heat · Del`;
        }
        else if (l.sel?.kind === "probe")
            info = "probe — drag it anywhere; it reads the causal timeline at that point";
        // wrap the hint line to the available width (max 2 lines, ellipsized: it must never run off the screen)
        c.font = `400 10px ${FONT}`;
        wrapLines((t) => c.measureText(t).width, info, w - 28, 2).forEach((ln, i) => text(c, ln, 14, botTop + 208 + i * 13, 10, "rgba(180,200,220,0.7)"));
        if (toast && now < toast.until) {
            c.font = `700 12px ${FONT}`;
            const tw = c.measureText(toast.text).width + 28;
            const ty = botTop - 34 - (trial ? 74 : 0);
            c.fillStyle = "rgba(127,219,202,0.92)";
            c.fillRect(w / 2 - tw / 2, ty, tw, 26);
            text(c, toast.text, w / 2, ty + 14, 12, "#05070b", "center", "700");
        }
    }
    return {
        isOpen: () => lab !== null,
        toScreen: (p) => [geo.x0 + p[0] * geo.s, geo.y0 + p[1] * geo.s],
        lab: () => lab,
        view: () => view,
        effects: () => led?.value ?? null,
        openTrial(idx) { startTrial(idx); },
        openDaily(seed) { startTrial(TRIALS.findIndex((t) => t.id === "designer"), seed); },
        openCustom(ct) { shelfIdx = null; custom = asTrial(ct); begin(custom, -1); },
        openShelf(idx) { openShelfAt(idx); },
        forge: () => ({ goal: fg.goal, sealed: fg.start !== null, last: fg.last }),
        trialIdx: () => (trial ? trial.idx : null),
        trialState: () => (trial ? { done: trial.done, ok: trial.res.ok, status: trial.res.status, custom: custom !== null, daily: pinSeed !== null && custom === null, seed: trial.seed } : null),
        open(spec) {
            trial = null;
            custom = null;
            fg.goal = null;
            fg.start = null;
            fg.startProbe = null;
            loopFrom = null;
            dropFork();
            lab = newLab(spec ?? defaultWorld());
            lastRev = -1;
            view = "map";
            drag = null;
            scrubbing = false;
            wf.clear();
        },
        share: () => (lab ? shareState(lab) : null),
        openSun(code) {
            if (!lab || !sunBench.load(code))
                return false;
            view = "map";
            sunBench.open = true;
            return true;
        },
        openFork(ab) {
            trial = null;
            custom = null;
            fg.goal = null;
            fg.start = null;
            fg.startProbe = null;
            loopFrom = null;
            dropFork();
            const mine = ab.editing === "B" ? ab.b : ab.a, other = ab.editing === "B" ? ab.a : ab.b;
            lab = newLab(JSON.parse(JSON.stringify(mine)));
            const pin = newLab(JSON.parse(JSON.stringify(other)));
            const at = (v) => Math.min(SIZE, Math.max(0, v));
            for (const q of [lab, pin]) {
                q.probe = [at(ab.probe[0]), at(ab.probe[1])];
                q.probeZ = Math.min(DEPTH_MAX, Math.max(-DEPTH_MAX, ab.z));
                q.probeW = Math.min(DEPTH_MAX, Math.max(-DEPTH_MAX, ab.w));
            }
            fork = { other: pin, editing: ab.editing, id: ++forks };
            ledSel = ab.focus && (mine.emitters.some((e) => e.id === ab.focus) || other.emitters.some((e) => e.id === ab.focus)) ? ab.focus : null;
            ledJump = ledSel !== null;
            stage = "test";
            lastRev = -1;
            view = "map";
            drag = null;
            scrubbing = false;
            wf.clear();
        },
        close() { sunBench.open = false; dropFork(); trial = null; custom = null; shelfIdx = null; lab = null; drag = null; scrubbing = false; wf.clear(); },
        draw(ctx, w, h, now, dt) {
            if (!lab)
                return;
            if (lab.playing) {
                lab.t += dt * SPEEDS[lab.speedIdx];
                if (lab.t >= TMAX) {
                    lab.t = TMAX;
                    lab.playing = false;
                }
                if (pairStop !== null && lab.t >= pairStop) {
                    lab.t = pairStop;
                    lab.playing = false;
                }
            }
            if (!lab.playing)
                pairStop = null;
            if (hooks.onFork) {
                const key = fork && !trial ? `${lab.rev}|${fork.id}|${fork.editing}|${lab.probe[0]},${lab.probe[1]}|${lab.probeZ},${lab.probeW}|${ledSel ?? (lab.sel?.kind === "emitter" ? lab.sel.id : "")}` : "";
                if (!key) {
                    if (sharedOn) {
                        sharedOn = false;
                        shareKey = "";
                        hooks.onFork(null);
                    }
                }
                else if (key !== shareKey && now - shareAt >= SHARE_GAP) {
                    shareKey = key;
                    shareAt = now;
                    sharedOn = true;
                    hooks.onFork(shareState(lab));
                }
            }
            if (lab.rev !== lastRev) {
                lastRev = lab.rev;
                if (!trial)
                    hooks.onChange(lab.spec);
            }
            if (trial) {
                trial.res = judgeTrial(cur(), lab, { guess: trial.guess, seed: trial.seed, post: trial.post });
                if (!trial.done)
                    trial.secs += dt;
                trial.held = trial.res.ok ? trial.held + dt : 0;
                if (!trial.done && trial.held >= HOLD) {
                    trial.done = true;
                    trial.edits = lab.rev;
                    say(pinSeed !== null && !custom && hooks.dailyText ? "TRIAL CLEARED · SHARE copies the result" : "TRIAL CLEARED");
                    if (shelfIdx !== null)
                        hooks.onTrial?.(shelf()[shelfIdx].id);
                    else if (!custom) {
                        if (pinSeed !== null)
                            hooks.onDaily?.();
                        else
                            hooks.onTrial?.(cur().id);
                    }
                }
            }
            pumpFields(lab);
            layout(ctx, w, h);
            ctx.fillStyle = "#05070b";
            ctx.fillRect(0, 0, w, h);
            if (view === "st")
                drawSpacetime(ctx, lab);
            if (view === "sl")
                drawSlice(ctx, lab);
            else {
                drawWorld(ctx, lab, now);
                drawOrderMap(ctx, lab);
                if (view === "map")
                    drawFork(ctx, lab);
                drawArray(ctx, lab);
            }
            ledHits = [];
            if (view === "map")
                drawLedger(ctx, lab);
            if (trial)
                drawTrial(ctx, now);
            else
                drawForge(ctx, lab);
            if (!geo.led)
                sunBench.open = false;
            if (sunBench.open && geo.led)
                ledHits = sunBench.draw(ctx, geo.x0, geo.y0, geo.led.x + geo.led.w - geo.x0, Math.max(SIZE * geo.s, geo.led.h), now);
            drawToolbar(ctx, lab);
            drawBottom(ctx, lab, now);
        },
        key(k, shift) {
            const l = lab;
            if (!l)
                return false;
            // the Sun test covers the workbench: no key may edit the world hidden behind it
            if (sunBench.open) {
                if (k === "escape")
                    sunBench.open = false;
                return true;
            }
            const n = Number(k);
            if (n >= 1 && n <= TOOLS.length) {
                l.tool = TOOLS[n - 1].id;
                return true;
            }
            if (k === "`") {
                activate("epoch");
                return true;
            }
            if (k in LAW_HOTKEY && !shift) {
                lawStep(LAW_HOTKEY[k]);
                return true;
            }
            switch (k) {
                case " ":
                    activate("play");
                    return true;
                case "arrowleft":
                    l.t = Math.max(0, l.t - (shift ? 5 : 1));
                    return true;
                case "arrowright":
                    l.t = Math.min(TMAX, l.t + (shift ? 5 : 1));
                    return true;
                case "v":
                    activate("view");
                    return true;
                case "b":
                    activate("bulk");
                    return true;
                case "s":
                    if (view === "sl") {
                        activate("plane");
                        return true;
                    }
                    return false;
                case "z":
                case "i": {
                    const ax = k === "i" ? "w" : "z";
                    if (!l.spec.bulk) {
                        say("bulk is off: press B for a hidden axis");
                        return true;
                    }
                    if (ax === "w" && !l.spec.bulk2) {
                        say("press B again for a second hidden axis (4D)");
                        return true;
                    }
                    const sel = l.sel && l.sel.kind !== "domain" ? l.sel : { kind: "probe", id: "probe" };
                    setDepth(l, sel, shift ? -4 : 4, ax);
                    wf.clear();
                    const e = l.spec.emitters.find((q) => q.id === sel.id);
                    say(`${sel.id} ${ax} ${sel.kind === "probe" ? (ax === "z" ? l.probeZ : l.probeW) : ((ax === "z" ? e?.z : e?.w) ?? 0)}`);
                    return true;
                }
                case "q":
                case "w":
                case "e":
                case "r":
                case "y": {
                    const sl = l.sel;
                    if (sl?.kind !== "emitter")
                        return false;
                    const ok = k === "y" ? removeFeedback(l, sl.id)
                        : adjustFeedback(l, sl.id, k === "q" || k === "w" ? "gain" : "delay", k === "w" || k === "r" ? 1 : -1);
                    if (!ok)
                        say("select an emitter with a feedback loop (LOOP tool)");
                    else
                        wf.clear();
                    return true;
                }
                case "tab":
                    if (trial) {
                        if (shelfIdx !== null)
                            openShelfAt(shelfIdx + (shift ? -1 : 1));
                        else
                            startTrial(custom ? (shift ? -1 : 0) : trial.idx + (shift ? -1 : 1));
                        return true;
                    }
                    return false;
                case "a":
                    activate("court");
                    return true;
                case "f":
                    activate("goal");
                    return true;
                case "o":
                    activate("seal");
                    return true;
                case "c": {
                    const sl = l.sel;
                    if (sl?.kind !== "domain")
                        return false;
                    if (clearDrifts(l, sl.id)) {
                        wf.clear();
                        say(`${sl.id}: clock flattened`);
                    }
                    else
                        say("that clock has no drifts");
                    return true;
                }
                case "j":
                    activate("zeta");
                    return true;
                case "k":
                    activate("cut");
                    return true;
                case "u":
                    activate("uncut");
                    return true;
                case "h":
                    activate("heat");
                    return true;
                case "l":
                    activate("link");
                    return true;
                case "escape":
                    hooks.onExit();
                    return true;
                case "delete":
                case "backspace":
                    if (l.sel)
                        removeSel(l, l.sel);
                    return true;
                case "[":
                    if (l.sel)
                        adjust(l, l.sel, "size", -1);
                    return true;
                case "]":
                    if (l.sel)
                        adjust(l, l.sel, "size", 1);
                    return true;
                case "-":
                    if (l.sel)
                        adjust(l, l.sel, l.sel.kind === "emitter" ? "period" : "rate", l.sel.kind === "emitter" ? 1 : -1);
                    return true;
                case "=":
                case "+":
                    if (l.sel)
                        adjust(l, l.sel, l.sel.kind === "emitter" ? "period" : "rate", l.sel.kind === "emitter" ? -1 : 1);
                    return true;
                case "(":
                case ")":
                case "{":
                case "}": {
                    if (l.sel?.kind !== "emitter")
                        return false;
                    if (!travel(l, l.sel, k === "(" || k === ")" ? "x" : "y", k === "(" || k === "{" ? -1 : 1))
                        say("relays and loops stay put: move a free emitter");
                    else {
                        wf.clear();
                        const e = l.spec.emitters.find((q) => q.id === l.sel?.id);
                        say(`${l.sel.id} travels (${e?.vx ?? 0}, ${e?.vy ?? 0}) per second`);
                    }
                    return true;
                }
                case ",":
                case ".":
                case "<":
                case ">": {
                    if (l.sel?.kind === "emitter") {
                        const ax = k === "<" || k === ">" ? "w" : "z";
                        if (!l.spec.bulk)
                            say("slide needs a hidden axis: press B");
                        else if (!slide(l, l.sel, ax, k === "," || k === "<" ? -1 : 1))
                            say(ax === "w" && l.spec.bulk && !l.spec.bulk2 ? "press B again for a second hidden axis" : "relays and loops stay put: slide a free emitter");
                        else {
                            wf.clear();
                            const e = l.spec.emitters.find((q) => q.id === l.sel?.id);
                            say(`${l.sel.id} slides z ${e?.vz ?? 0}${l.spec.bulk2 ? ` w ${e?.vw ?? 0}` : ""} per second`);
                        }
                        return true;
                    }
                    if (l.sel && !driftRate(l, l.sel, k === "," ? 0.5 : 2))
                        say("scrub past the last drift (domains only)");
                    return true;
                }
                default: return false;
            }
        },
        pointerDown(x, y) {
            const l = lab;
            if (!l)
                return;
            const b = btns.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
            if (b) {
                sunBench.open = false;
                activate(b.id);
                return;
            }
            const row = ledHits.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
            if (row) {
                if (row.id === "sun:open")
                    sunBench.open = true;
                else if (row.id === "sun:link")
                    void hooks.copy(hooks.sunLink ? hooks.sunLink(sunBench.code()) : sunBench.code()).then((ok) => say(ok ? "Sun test link copied" : "copy unavailable"));
                else if (row.id.startsWith("sun:fly:"))
                    openApproach(Number(row.id.slice(8)));
                else if (row.id === "sun:orbit")
                    circling = [x, y];
                else if (row.id.startsWith("sun:"))
                    sunBench.act(row.id);
                else if (row.id === "more")
                    ledMore = !ledMore;
                else if (row.id.startsWith("act:"))
                    activate(row.id.slice(4));
                else if (row.id === "replay")
                    replayPair(l);
                else if (row.id === "pair") {
                    ledPair = !ledPair;
                    if (ledPair)
                        replayPair(l);
                    else {
                        l.playing = false;
                        pairStop = null;
                    }
                }
                else if (row.id.startsWith("page:")) {
                    ledStart = Number(row.id.slice(5));
                    ledSel = null;
                    l.sel = null;
                }
                else {
                    ledSel = row.id.slice(4);
                    l.sel = null;
                    ledPair = false;
                }
                return;
            }
            if (y >= geo.botTop && y <= geo.botTop + 40 && x >= geo.trackX0 - 12) {
                scrubbing = true;
                setT(x);
                return;
            }
            if (sunBench.open)
                return;
            const p = toWorld(x, y);
            if (view === "sl") {
                if (inWorld(p)) {
                    sliceDrag = true;
                    sliceMove(l, p);
                }
                return;
            }
            if (inWorld(p))
                place(p);
        },
        pointerMove(x, y) {
            const l = lab;
            if (!l)
                return;
            if (scrubbing) {
                setT(x);
                return;
            }
            if (circling) {
                circle(x - circling[0], y - circling[1]);
                circling = [x, y];
                return;
            }
            if (sliceDrag) {
                sliceMove(l, toWorld(x, y));
                return;
            }
            if (drag) {
                const p = toWorld(x, y);
                moveSel(l, drag, p);
            }
        },
        pointerUp() { circling = null; drag = null; scrubbing = false; sliceDrag = false; },
    };
}
