/** SUN TEST: the extra radar echo time on a path that passes the Sun, in real units, as an A/B experiment.
 *  GRAVITY (Shapiro delay) acts like a refractive index n(r) = 1 + 2GM/(c² r), summed along the path; all radio
 *  frequencies are delayed alike. The CORONA's free electrons add a delay ∫N dl / (2 c n_crit) that falls as 1/f².
 *  Two frequencies therefore separate the two.
 *  Plasma formula and both density models as quoted in Verma et al., A&A 2013 (arXiv:1206.5667):
 *  quiet Sun = Leblanc et al. 1998 (solar minimum, 1.3 to 215 Sun radii), active Sun = Muhleman et al. 1977
 *  (Mariner 7, solar maximum, 5 to 100 Sun radii).
 *  Left out: bending of the path, turbulence, noise, latitude, orbital motion; same frequency up and down. */
import { FONT, text } from "../game/render.js";
import { wrapLines } from "./wrap.js";
import { GAMMAS, drawWarp } from "./warp.js";
import { drawSky } from "./eclipse.js";
import { drawHole } from "./horizon.js";
const GM = 1.32712440018e20, C = 299792458, AU = 1.495978707e11, RSUN = 6.957e8;
export const PLANETS = [{ name: "Mercury", au: 0.3871 }, { name: "Venus", au: 0.7233 }, { name: "Mars", au: 1.5237 }];
export const CLOSEST = [1, 1.6, 3, 10, 30, 80];
/** electron density in cm⁻³ as [coefficient, power of Sun radii]; `from` is the closest pass the model was fitted to */
export const CORONA = [
    { name: "none", label: "NO CORONA", from: 0, terms: [] },
    { name: "quiet Sun", label: "QUIET SUN", from: 1.3, terms: [[0.8e8, 6], [0.41e7, 4], [0.33e6, 2]] },
    { name: "active Sun", label: "ACTIVE SUN", from: 5, terms: [[1.3e8, 6], [0.66e6, 2.08]] },
];
/** radio links in GHz: the low and high band of each */
export const LINKS = [
    { label: "S+X (VIKING)", bands: [{ name: "S", ghz: 2.3 }, { name: "X", ghz: 8.4 }] },
    { label: "X+Ka (CASSINI)", bands: [{ name: "X", ghz: 8.4 }, { name: "Ka", ghz: 32 }] },
];
/** Viking measured γ to ±0.002 */
export const VIKING_GAMMA_ERR = 0.002;
/** integral of f(r) along the straight path Earth → closest pass b → target (metres) */
function alongPath(au, b, f) {
    const leg = (r) => Math.sqrt(r * r - b * b);
    const end = leg(au * AU);
    let s = -leg(AU), sum = 0;
    while (s < end) {
        const ds = Math.min(0.01 * Math.hypot(s, b), end - s), mid = s + ds / 2;
        sum += f(Math.hypot(mid, b)) * ds;
        s += ds;
    }
    return sum;
}
/** Round-trip extra time from gravity in microseconds, Earth to a body on the far side of the Sun, passing bR solar radii from its centre. */
export function sunDelay(au, bR) {
    return 2 * (2 * GM / (C * C * C)) * alongPath(au, bR * RSUN, (r) => 1 / r) * 1e6;
}
/** electrons per cm³ at r Sun radii */
export function density(corona, r) {
    return CORONA[corona].terms.reduce((n, [k, p]) => n + k * r ** -p, 0);
}
/** Round-trip extra time from the corona in microseconds at one frequency. */
export function plasmaDelay(au, bR, corona, ghz) {
    if (!CORONA[corona].terms.length)
        return 0;
    const nCrit = 1.240e4 * (ghz * 1000) ** 2;
    return 2 * alongPath(au, bR * RSUN, (r) => density(corona, r / RSUN)) / (2 * C * nCrit) * 1e6;
}
/** gravity delay from two measured delays, using only that the corona's part falls as 1/f² */
export function solveGravity(tLo, tHi, fLo, fHi) {
    return tLo - (tLo - tHi) / (1 - (fLo / fHi) ** 2);
}
export const DEFAULT_SETUP = { planet: 2, near: 3, gravity: true, corona: 1, link: 0 };
export function readSun(s) {
    const au = PLANETS[s.planet].au, bR = CLOSEST[s.near], [lo, hi] = LINKS[s.link].bands;
    const g = s.gravity ? sunDelay(au, bR) : 0;
    // below 1.3 Sun radii neither model says anything: report nothing rather than a number
    if (s.corona !== 0 && bR < CORONA[1].from)
        return { g, tLo: null, tHi: null, pLo: null, solved: null, gamma: null, extrapolated: false };
    const pLo = plasmaDelay(au, bR, s.corona, lo.ghz), pHi = plasmaDelay(au, bR, s.corona, hi.ghz);
    const tLo = g + pLo, tHi = g + pHi;
    return {
        g, tLo, tHi, pLo,
        solved: solveGravity(tLo, tHi, lo.ghz, hi.ghz),
        gamma: s.gravity ? 2 * tLo / g - 1 : null,
        extrapolated: s.corona !== 0 && bR < CORONA[s.corona].from,
    };
}
/** a setup as five digits: planet, closest pass, gravity, corona, link; a pinned A follows after a dash */
export function encodeSun(now, pinned, warp = null, sky = false, hole = null) {
    const one = (s) => `${s.planet}${s.near}${s.gravity ? 1 : 0}${s.corona}${s.link}`;
    return `${one(now)}${pinned ? `-${one(pinned)}` : ""}${warp === null ? "" : `w${warp}${sky ? "e" : ""}${hole ? `b${hole[0]}${hole[1]}` : ""}`}`;
}
/** null on anything that is not exactly a code encodeSun can produce */
export function decodeSun(code) {
    const m = /^([0-2][0-5][01][0-2][01])(?:-([0-2][0-5][01][0-2][01]))?(?:w([0-5])(e)?(?:b([01])([0-4]))?)?$/.exec(code);
    if (!m)
        return null;
    const one = (d) => ({ planet: Number(d[0]), near: Number(d[1]), gravity: d[2] === "1", corona: Number(d[3]), link: Number(d[4]) });
    return { now: one(m[1]), pinned: m[2] ? one(m[2]) : null, ...(m[3] ? { warp: Number(m[3]), ...(m[4] ? { sky: true } : {}), ...(m[5] ? { hole: [Number(m[5]), Number(m[6])] } : {}) } : {}) };
}
const KEYS = ["planet", "near", "gravity", "corona", "link"];
const NAMES = { planet: "target", near: "closest pass", gravity: "gravity", corona: "corona", link: "radio bands" };
function valueName(s, k) {
    return k === "planet" ? PLANETS[s.planet].name : k === "near" ? `${CLOSEST[s.near]} R☉` : k === "gravity" ? (s.gravity ? "on" : "off")
        : k === "corona" ? CORONA[s.corona].name : LINKS[s.link].bands.map((b) => b.name).join("+");
}
export const us = (x) => x === 0 ? "0" : `${Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)}`;
const signed = (x) => `${x >= 0 ? "+" : "−"}${us(Math.abs(x))}`;
/** differences below this many µs are not shown as a change */
const TOL = 0.005;
const moved = (x, y) => (x === null || y === null ? x !== y : Math.abs(x - y) >= TOL);
/** what differs between A and B; with more than one change, what undoing each one alone would do to B */
export function sunCauses(a, b) {
    const diff = KEYS.filter((k) => a[k] !== b[k]), rb = readSun(b);
    return diff.map((k) => {
        const label = `${NAMES[k]} ${valueName(a, k)} → ${valueName(b, k)}`;
        if (diff.length < 2)
            return { label, alone: "" };
        const u = readSun({ ...b, [k]: a[k] });
        const parts = [moved(u.g, rb.g) ? `gravity ${signed(u.g - rb.g)} µs` : "",
            u.pLo === null || rb.pLo === null ? (u.pLo !== rb.pLo ? "corona becomes readable or unreadable" : "") : moved(u.pLo, rb.pLo) ? `low-band corona ${signed(u.pLo - rb.pLo)} µs` : ""].filter(Boolean);
        return { label, alone: parts.length ? `undone alone: ${parts.join(", ")}` : "undone alone: no number moves" };
    });
}
/** the answer first, in one sentence */
export function sunVerdict(now, pinned) {
    const r = readSun(now), [lo, hi] = LINKS[now.link].bands, at = `${CLOSEST[now.near]} R☉`;
    if (!pinned) {
        if (r.tLo === null)
            return now.gravity ? `At ${at} the corona models do not reach, so only gravity is known: ${us(r.g)} µs late.` : `At ${at} the corona models do not reach and gravity is off: nothing can be computed.`;
        if (now.corona === 0)
            return now.gravity ? `With no corona both bands are ${us(r.g)} µs late: all of it is gravity.` : "No gravity and no corona: the echo is on time.";
        return `The ${lo.ghz} GHz echo is ${us(r.tLo)} µs late and the ${hi.ghz} GHz echo ${us(r.tHi)} µs: ${us(r.g)} µs of that is gravity.`;
    }
    if (!sunCauses(pinned, now).length)
        return "A is pinned. Change one thing and see which numbers move.";
    const a = readSun(pinned), dg = r.g - a.g, gMoved = moved(a.g, r.g);
    if (a.pLo === null || r.pLo === null) {
        const g = gMoved ? `Gravity moved: ${us(a.g)} → ${us(r.g)} µs.` : `Gravity stays at ${us(r.g)} µs.`;
        return a.pLo === r.pLo ? g : `${g} The corona cannot be compared: one side passes closer than the models reach.`;
    }
    const pMoved = moved(a.pLo, r.pLo);
    if (gMoved && pMoved)
        return `Two things moved: gravity ${us(a.g)} → ${us(r.g)} µs, the corona's share ${us(a.pLo)} → ${us(r.pLo)} µs.`;
    if (gMoved)
        return `Both bands moved by the same ${signed(dg)} µs: that is the mark of gravity.`;
    if (pMoved)
        return `Gravity holds at ${us(r.g)} µs; only the corona's share moved (${us(a.pLo)} → ${us(r.pLo)} µs on the low band).`;
    return "Nothing measurable changed.";
}
export function createSunBench() {
    let now = { ...DEFAULT_SETUP }, pinned = null;
    /** the γ on show in BEND SPACE (null: on the bench), and the shape of space easing toward it */
    let warp = null, shape = 1, sky = false;
    let hole = null;
    const bench = {
        open: false,
        state: () => ({ now: { ...now }, pinned: pinned ? { ...pinned } : null }),
        code: () => encodeSun(now, pinned, warp, sky, hole),
        load(code) {
            const s = decodeSun(code);
            if (!s)
                return false;
            now = s.now;
            pinned = s.pinned;
            warp = s.warp ?? null;
            sky = !!s.sky;
            hole = s.hole ?? null;
            return true;
        },
        act(id) {
            const [, k, v] = id.split(":");
            if (k === "close")
                bench.open = false;
            else if (k === "warp") {
                warp = 2;
                shape = 1;
            }
            else if (k === "wback") {
                warp = null;
                sky = false;
            }
            else if (k === "sky") {
                sky = true;
                hole = null;
            }
            else if (k === "hole")
                hole = [0, 2];
            else if (k === "bh")
                hole = [Number(v), hole?.[1] ?? 2];
            else if (k === "bm")
                hole = [hole?.[0] ?? 0, Number(v)];
            else if (k === "ground")
                sky = false;
            else if (k === "w")
                warp = Number(v);
            else if (k === "pin")
                pinned = { ...now };
            else if (k === "end")
                pinned = null;
            else if (k === "swap") {
                if (pinned)
                    [now, pinned] = [pinned, now];
            }
            else if (k === "g")
                now = { ...now, gravity: !now.gravity };
            else if (k === "p")
                now = { ...now, planet: Number(v) };
            else if (k === "b")
                now = { ...now, near: Number(v) };
            else if (k === "c")
                now = { ...now, corona: Number(v) };
            else if (k === "f")
                now = { ...now, link: Number(v) };
        },
        draw(c, x, y, w, h, time = 0) {
            const hits = [], r = readSun(now), a = pinned ? readSun(pinned) : null, [lo, hi] = LINKS[now.link].bands;
            const bright = "#e8f1ff", soft = "rgba(200,215,235,0.75)", faint = "rgba(180,200,220,0.6)", sun = "#ffd278", teal = "#7fdbca", violet = "#c9a6ff";
            c.fillStyle = "#05070b";
            c.fillRect(x, y, w, h);
            c.strokeStyle = "rgba(255,210,120,0.5)";
            c.lineWidth = 1;
            c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            const two = w >= 620, lw = two ? Math.min(470, Math.round(w * 0.6)) : w, inner = lw - 24;
            let cy = y + 18;
            const para = (s, color, size = 11, max = 2, weight = "400", left = x + 12, width = inner) => {
                c.font = `${weight} ${size}px ${FONT}`;
                for (const ln of wrapLines((q) => c.measureText(q).width, s, width, max)) {
                    text(c, ln, left, cy, size, color, "left", weight, width);
                    cy += size + 4;
                }
            };
            const button = (label, id, bx, by, bw, on = false) => {
                if (on) {
                    c.fillStyle = "rgba(255,210,120,0.22)";
                    c.fillRect(bx, by, bw, 20);
                }
                c.strokeStyle = "rgba(127,219,202,0.6)";
                c.strokeRect(bx + 0.5, by + 0.5, bw - 1, 19);
                text(c, label, bx + bw / 2, by + 11, 10, on ? sun : teal, "center", "700", bw - 6);
                hits.push({ id, x: bx, y: by, w: bw, h: 20 });
            };
            const row = (items) => {
                const bw = inner / items.length;
                items.forEach((it, i) => button(it.label, it.id, x + 12 + i * bw, cy, bw - 4, it.on));
                cy += 24;
            };
            if (warp !== null) {
                shape += (GAMMAS[warp] - shape) * 0.07;
                if (hole) {
                    hits.push({ id: "sun:orbit", ...drawHole(c, x, y, w, h, { target: hole[0], scale: hole[1], now: time }, button) });
                    return hits;
                }
                if (sky) {
                    drawSky(c, x, y, w, h, { index: warp, shape, now: time }, button);
                    button("BLACK HOLE ▶", "sun:hole", x + 276, y + h - 26, 120);
                    return hits;
                }
                drawWarp(c, x, y, w, h, { delayOurs: sunDelay(PLANETS[now.planet].au, CLOSEST[now.near]), bR: CLOSEST[now.near], near: now.near, target: PLANETS[now.planet].name, index: warp, shape, now: time }, button);
                button("LOOK UP ▶", "sun:sky", x + 276, y + h - 26, 110);
                return hits;
            }
            para(sunVerdict(now, pinned), bright, 14, 3, "700");
            cy += 2;
            row(PLANETS.map((q, i) => ({ label: q.name, id: `sun:p:${i}`, on: i === now.planet })));
            row(CLOSEST.map((q, i) => ({ label: `${q} R☉`, id: `sun:b:${i}`, on: i === now.near })));
            row(CORONA.map((q, i) => ({ label: q.label, id: `sun:c:${i}`, on: i === now.corona })));
            row([...LINKS.map((q, i) => ({ label: q.label, id: `sun:f:${i}`, on: i === now.link })), { label: now.gravity ? "GRAVITY ON" : "GRAVITY OFF", id: "sun:g", on: now.gravity }]);
            row([...(pinned ? [{ label: "SWAP A↔B", id: "sun:swap" }, { label: "END A/B", id: "sun:end" }] : [{ label: "PIN THIS AS A", id: "sun:pin" }]),
                { label: "BEND SPACE ▶", id: "sun:warp" }, { label: "COPY LINK", id: "sun:link" }, { label: "BACK", id: "sun:close" }]);
            // the table: every effect, in A and in B
            cy += 10;
            const col = [x + 12, x + 12 + inner * 0.55, x + 12 + inner * 0.72, x + 12 + inner];
            const cells = (s, color, bColor, weight = "400") => {
                text(c, s[0], col[0], cy, 11, color, "left", weight, inner * 0.42);
                if (s[1])
                    text(c, s[1], col[1], cy, 11, violet, "right", weight, inner * 0.15);
                text(c, s[2], col[2], cy, 11, bright, "right", "700", inner * 0.16);
                if (s[3])
                    text(c, s[3], col[3], cy, 11, bColor, "right", weight, inner * 0.27);
                cy += 17;
            };
            cells(["round trip, extra µs", a ? "A" : "", a ? "B (now)" : "now", a ? "change" : ""], faint, faint);
            const num = (v, est) => (v === null ? "—" : `${us(v)}${est ? "*" : ""}`);
            const effect = (label, av, bv, est = true) => {
                const same = a ? !moved(av, bv) : true;
                const diff = !a ? "" : same ? "same" : av === null || bv === null ? "n/a" : signed(bv - av);
                cells([label, a ? num(av, est && a.extrapolated) : "", num(bv, est && r.extrapolated), diff], soft, same ? faint : sun);
            };
            const names = pinned && pinned.link !== now.link ? ["low band echo", "high band echo"] : [`${lo.name} ${lo.ghz} GHz echo`, `${hi.name} ${hi.ghz} GHz echo`];
            effect(names[0], a?.tLo, r.tLo);
            effect(names[1], a?.tHi, r.tHi);
            effect("corona's share, low band", a?.pLo, r.pLo);
            effect("gravity, solved from both", a?.solved, r.solved, false);
            const gm = (v) => (v === null ? "—" : v.toFixed(3));
            cells(["γ read from low band alone", a ? gm(a.gamma) : "", gm(r.gamma), !a ? "" : gm(a.gamma) === gm(r.gamma) ? "same" : a.gamma === null || r.gamma === null ? "n/a" : `${r.gamma >= a.gamma ? "+" : "−"}${Math.abs(r.gamma - a.gamma).toFixed(3)}`], soft, a && gm(a.gamma) !== gm(r.gamma) ? sun : faint);
            cy += 3;
            if (r.gamma !== null) {
                const off = Math.abs(r.gamma - 1);
                para(off > VIKING_GAMMA_ERR ? `One band alone is off by ${off.toFixed(3)}, more than Viking's ±${VIKING_GAMMA_ERR}: the second band is needed.` : `One band alone is within Viking's ±${VIKING_GAMMA_ERR} here (general relativity says γ = 1).`, off > VIKING_GAMMA_ERR ? sun : teal, 10, 2);
            }
            if (r.extrapolated || a?.extrapolated)
                para(`* the active Sun model was fitted from ${CORONA[2].from} R☉ out; closer in it is extrapolated.`, faint, 10, 2);
            if (pinned) {
                for (const q of sunCauses(pinned, now).slice(0, 5))
                    para(`Changed: ${q.label}${q.alone ? ` · ${q.alone}` : ""}`, sun, 10, 2);
            }
            para("Why two bands: a corona delays as 1 ÷ frequency², gravity delays every frequency alike.", soft, 10, 2);
            const foot = "Computed, not measured. Left out: bending, turbulence, noise.";
            // the path (not to scale) and the delay against closest pass
            if (two) {
                const rx = x + lw + 6, rw = w - lw - 18;
                const my = y + 44, ex = rx + 16, tx = rx + rw - 20, mx = (ex + tx) / 2, dip = 17 + now.near * 4;
                c.fillStyle = sun;
                c.beginPath();
                c.arc(mx, my, 14, 0, Math.PI * 2);
                c.fill();
                if (now.corona) {
                    c.strokeStyle = "rgba(255,210,120,0.3)";
                    for (const rr of now.corona === 2 ? [20, 26, 33] : [20, 28]) {
                        c.beginPath();
                        c.arc(mx, my, rr, 0, Math.PI * 2);
                        c.stroke();
                    }
                }
                c.strokeStyle = now.gravity ? sun : teal;
                c.beginPath();
                c.moveTo(ex, my - dip);
                c.lineTo(tx, my - dip);
                c.stroke();
                for (const [px, name] of [[ex, "Earth"], [tx, PLANETS[now.planet].name]]) {
                    c.fillStyle = bright;
                    c.beginPath();
                    c.arc(px, my - dip, 4, 0, Math.PI * 2);
                    c.fill();
                    text(c, name, px, my - dip + 16, 10, soft, "center");
                }
                const gx = rx + 8, gw = rw - 16, gy = y + 118, gh = Math.max(60, h - 118 - 86);
                const from = now.corona || pinned?.corona ? CORONA[1].from : 1;
                const curve = (s, ghz) => (b) => (s.gravity ? sunDelay(PLANETS[s.planet].au, b) : 0) + plasmaDelay(PLANETS[s.planet].au, b, s.corona, ghz);
                const curves = [
                    ...(pinned ? [{ color: violet, label: `A, ${LINKS[pinned.link].bands[0].ghz} GHz`, at: curve(pinned, LINKS[pinned.link].bands[0].ghz) }] : []),
                    { color: sun, label: `${lo.ghz} GHz`, at: curve(now, lo.ghz) },
                    { color: teal, label: `${hi.ghz} GHz`, at: curve(now, hi.ghz) },
                    { color: bright, label: "gravity alone", at: (b) => (now.gravity ? sunDelay(PLANETS[now.planet].au, b) : 0) },
                ];
                const bs = Array.from({ length: 29 }, (_, i) => from * (80 / from) ** (i / 28));
                const vals = curves.map((q) => bs.map(q.at));
                // the scale follows gravity and the two points; a corona blowing up near the Sun runs off the top
                const top = Math.max(1, ...[r, a].map((q) => (q?.tLo ?? 0) * 1.15), ...[now, pinned].map((q) => (q ? 2 * sunDelay(PLANETS[q.planet].au, CORONA[1].from) : 0)));
                const px = (b) => gx + (Math.log(b) / Math.log(80)) * gw, py = (v) => gy + gh - (v / top) * gh;
                c.strokeStyle = "rgba(180,200,220,0.35)";
                c.beginPath();
                c.moveTo(gx, gy);
                c.lineTo(gx, gy + gh);
                c.lineTo(gx + gw, gy + gh);
                c.stroke();
                curves.forEach((q, i) => {
                    c.save();
                    c.beginPath();
                    c.rect(gx, gy, gw, gh + 2);
                    c.clip();
                    c.strokeStyle = q.color;
                    c.beginPath();
                    bs.forEach((b, j) => { if (j)
                        c.lineTo(px(b), py(vals[i][j]));
                    else
                        c.moveTo(px(b), py(vals[i][j])); });
                    c.stroke();
                    c.restore();
                    text(c, q.label, gx + gw - 4, gy + 8 + i * 14, 10, q.color, "right", "700", gw - 40);
                });
                const bR = CLOSEST[now.near];
                if (r.tLo !== null)
                    for (const [v, color] of [[r.tLo, sun], [r.tHi, teal]]) {
                        c.fillStyle = color;
                        c.beginPath();
                        c.arc(px(bR), py(v), 4, 0, Math.PI * 2);
                        c.fill();
                    }
                text(c, `${us(top)} µs (curves above run off)`, gx + 4, gy - 8, 10, soft, "left", "400", gw);
                text(c, "closest pass: 1 to 80 Sun radii", gx + gw / 2, gy + gh + 12, 10, soft, "center", "400", gw);
                cy = y + h - 52;
                para("Measured: Viking ranging found γ = 1.000 ± 0.002 (1979); Cassini, on X and Ka, 1 + (2.1 ± 2.3)×10⁻⁵ (2003).", teal, 10, 3, "400", rx + 8, rw - 16);
            }
            text(c, foot, x + 12, y + h - 10, 9, faint, "left", "400", inner);
            return hits;
        },
    };
    return bench;
}
