// OGLE-2022-BLG-0288: I-band readings from the OGLE Early Warning System file phot.dat
// (HJD - 2450000, magnitude), supplied by the owner from the OGLE site. Every quoted error is 0.003 mag.
// Judges a universe's rules against them.
import { openWeigh } from "./weigh.js";
import { THEIR_LAWS, THEIR_SPACES } from "./wormhole.js";
export const RAW = `
9795.61989 14.662,9795.65711 14.661,9795.70199 14.665,9795.73675 14.665,9795.77479 14.665,9796.64337 14.665,9796.67932 14.668,9796.72518 14.663,9796.76035 14.655,9797.60021 14.650,
9797.63582 14.658,9797.69125 14.654,9797.73461 14.657,9798.49951 14.656,9798.53588 14.659,9798.72230 14.654,9804.49748 14.657,9804.54129 14.663,9804.57774 14.657,9804.62097 14.653,
9804.65690 14.660,9804.70474 14.658,9805.52144 14.653,9805.56597 14.654,9805.60109 14.664,9805.64372 14.661,9805.67858 14.662,9805.72101 14.660,9806.56558 14.659,9806.62674 14.653,
9806.66163 14.657,9806.70748 14.661,9807.48285 14.658,9807.54358 14.668,9807.58378 14.662,9807.64737 14.668,9807.70523 14.653,9807.74658 14.660,9808.65943 14.658,9808.70461 14.653,
9808.74117 14.659,9809.60308 14.653,9810.47625 14.655,9810.53206 14.664,9810.66989 14.653,9810.71746 14.655,9811.51790 14.651,9811.58641 14.648,9811.70324 14.668,9812.48217 14.648,
9812.52609 14.659,9812.63223 14.656,9813.48110 14.654,9813.51617 14.656,9813.69702 14.651,9814.48330 14.664,9814.54701 14.659,9814.58198 14.663,9814.68084 14.656,9814.71540 14.646,
9815.53373 14.650,9815.56841 14.658,9815.69597 14.655,9816.49001 14.652,9816.53480 14.648,9816.57069 14.654,9816.69520 14.654,9817.52330 14.657,9817.58401 14.660,9817.64425 14.653,
9817.71545 14.655,9818.56267 14.639,9819.48421 14.657,9819.55538 14.655,9820.50946 14.656,9820.55750 14.657,9821.48276 14.660,9821.53347 14.654,9821.67054 14.658,9822.51023 14.649,
9822.55757 14.655,9823.57128 14.653,9823.61862 14.650,9824.52759 14.644,9824.58314 14.645,9825.61233 14.657,9829.55284 14.636,9830.66905 14.638,9831.52779 14.635,9831.59585 14.631,
9831.65592 14.631,9832.53773 14.619,9832.58923 14.627,9834.53414 14.615,9834.58157 14.614,9834.63201 14.621,9835.54756 14.596,9835.60984 14.612,9835.65682 14.606,9836.65295 14.599,
9838.50730 14.571,9838.56718 14.561,9838.61512 14.562,9840.51050 14.528,9840.55806 14.524,9840.60787 14.527,9841.52250 14.498,9841.56979 14.501,9841.61666 14.498,9843.57329 14.425,
9844.50434 14.367,9844.55779 14.369,9844.60521 14.365,9845.51604 14.319,9845.56411 14.305,9846.55649 14.229,9846.60503 14.211,9848.54263 13.957,9848.58943 13.948,9849.53402 13.794,
9850.56847 13.507,9850.61557 13.468,9851.61744 13.096,9852.53964 12.524,9852.58836 12.470,9857.53739 13.775,9859.49627 14.087,9859.54356 14.095,9859.59129 14.104,9860.53406 14.217,
9860.58108 14.212,9861.55604 14.304,9863.51088 14.429,9864.50074 14.464,9864.55721 14.462,9865.55159 14.496,9866.54581 14.531,9867.52961 14.550,9869.50229 14.583,9870.51218 14.589,
9874.51310 14.621,9877.50266 14.631,9994.86847 14.658,9999.86279 14.657,10003.85091 14.653,10007.84296 14.662,10012.83753 14.661,10015.83068 14.664`;
export const DATA = RAW.split(",").map(s => s.trim().split(" ").map(Number));
export const BASE = 14.657;
const flux = DATA.map(([, m]) => 10 ** (-0.4 * (m - BASE)));
const rms = (v) => Math.sqrt(v.reduce((a, e) => a + e * e, 0) / v.length);
/** how much the flat readings before the flare scatter, as a fraction of their brightness */
export const WOBBLE = ((v) => { const mean = v.reduce((a, b) => a + b, 0) / v.length; return rms(v.map((f) => f / mean - 1)); })(flux.filter((_, i) => DATA[i][0] < 9820));
/** readings taken while the star was brightened: the ones the miss is measured over */
export const BRIGHT = DATA.flatMap(([, m], i) => m < BASE - 0.03 ? [i] : []);
/** Point star, one mass. u and x are in units of our ring radius; bending = k / x^n (n = space dimensions - 2),
 *  so every number of dimensions bends equally at the ring. Returns [distance from the mass, magnification] per image. */
export function starImages(u, k, n) {
    u = Math.max(u, 1e-6);
    if (k === 0)
        return [[u, 1]];
    if (n === 0)
        return u < k ? [[u + k, (u + k) / u], [u - k, (k - u) / u]] : [[u + k, (u + k) / u]];
    const solve = (side, x) => {
        for (let i = 0; i < 60; i++) {
            const p = x ** (n - 1), step = (p * x * (x - side * u) - k) / (p * ((n + 1) * x - side * n * u));
            x -= step;
            if (Math.abs(step) < 1e-10)
                break;
        }
        return [side * x, x / (u * (1 + n * k / x ** (n + 1)))];
    };
    const turn = k ** (1 / (n + 1));
    return [solve(1, u + turn), solve(-1, turn)];
}
export const magnify = (u, k, n) => starImages(u, k, n).reduce((a, i) => a + i[1], 0);
export const sourceAt = (f, t) => Math.hypot(f.u0, (t - f.t0) / f.tE);
export const predict = (f, t, k, n) => f.fs * magnify(sourceAt(f, t), k, n) + f.fb;
/** best two brightness numbers for a given path, and the total squared fractional miss */
function score(t0, tE, u0, k, n) {
    const a = DATA.map(([t]) => magnify(Math.hypot(u0, (t - t0) / tE), k, n));
    let s = 0, sa = 0, sf = 0, saa = 0, saf = 0;
    a.forEach((v, i) => { const f = flux[i], w = 1 / (f * f); s += w; sa += w * v; sf += w * f; saa += w * v * v; saf += w * v * f; });
    const det = s * saa - sa * sa, fs = det > 1e-9 ? (s * saf - sa * sf) / det : 0, fb = (sf - fs * sa) / s;
    const err = a.map((v, i) => (fs * v + fb) / flux[i] - 1);
    return { t0, tE, u0, fs, fb, miss: rms(BRIGHT.map((i) => err[i])), sum: err.reduce((q, e) => q + e * e, 0) };
}
const found = new Map();
/** the best numbers this rule can choose for itself: coarse search over the whole range, then refined */
export function fitStar(k, n) {
    const key = `${k},${n}`, have = found.get(key);
    if (have)
        return have;
    let best = score(9853.5, 9, 0.065, k, n);
    if (k !== 0) {
        for (let t0 = 9853.2; t0 < 9854.2; t0 += 0.3)
            for (let tE = 4; tE < 80; tE *= 1.2)
                for (let u0 = 0.004; u0 < 0.5; u0 *= 1.3) {
                    const v = score(t0, tE, u0, k, n);
                    if (v.sum < best.sum)
                        best = v;
                }
        const step = [0.1, 0.8, 0.004];
        for (let it = 0; it < 500 && step[0] > 1e-4; it++) {
            let moved = false;
            for (let j = 0; j < 3; j++)
                for (const d of [1, -1]) {
                    const c = [best.t0, best.tE, best.u0];
                    c[j] += d * step[j];
                    if (c[1] < 0.5 || c[2] < 0.001)
                        continue;
                    const v = score(c[0], c[1], c[2], k, n);
                    if (v.sum < best.sum) {
                        best = v;
                        moved = true;
                    }
                }
            if (!moved)
                for (let j = 0; j < 3; j++)
                    step[j] /= 2;
        }
    }
    found.set(key, best);
    return best;
}
/** how one rule does: with the numbers fitted under our rules, or with its own refit */
export function judge(k, n, own) {
    if (k === 0)
        return fitStar(0, n);
    if (own)
        return fitStar(k, n);
    const o = fitStar(1, 1);
    return { ...o, miss: rms(BRIGHT.map((i) => predict(o, DATA[i][0], k, n) / flux[i] - 1)) };
}
export const holds = (miss) => miss < 2 * WOBBLE;
const day = (t) => new Date((t + 2450000 - 2440587.5) * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pc = (v) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
export function verdictText(k, n, own) {
    const f = judge(k, n, own), times = (f.miss / WOBBLE).toFixed(f.miss / WOBBLE < 10 ? 1 : 0);
    const head = holds(f.miss) ? "THIS UNIVERSE FITS THE STAR" : "THIS UNIVERSE BREAKS ON THE STAR";
    let why = `It misses by ${pc(f.miss)} on a typical reading taken during the flare; the flat readings wobble by ${pc(WOBBLE)}, so that is ${times}× the wobble (we call under 2× a fit).`;
    if (k === 0)
        why += " No bending means no flare, whatever numbers are chosen.";
    else if (k === 1 && n === 1)
        why += " These are our rules, so this is the check that the method works.";
    else if (!own)
        why += holds(f.miss) ? "" : " These are the numbers fitted under our rules. Press NUMBERS to let this universe choose its own.";
    else if (n === 1)
        why += ` It fits as well as ours: with ${f.tE.toFixed(1)} days in place of ${fitStar(1, 1).tE.toFixed(1)} the curve is identical, so this star cannot tell how strong gravity is.`;
    else if (!holds(f.miss))
        why += " Even with its own best numbers it cannot follow the shape.";
    return [head, why];
}
const W = 600, H = 150, R = 56, FROM = 9821, TO = 9879;
/** the real readings against the chosen rules, with the split star as it would look up close */
export function openRealStar(parent, law, space, rules, gone, fitted = false) {
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;right:16px;top:12px;width:min(600px,calc(100% - 56px));box-sizing:border-box;max-height:calc(100% - 160px);overflow:auto;padding:12px;background:rgba(4,10,18,0.95);border:1px solid #7fdbca;line-height:1.45;font-size:13px";
    const div = (css = "") => { const d = document.createElement("div"); d.style.cssText = css; return d; };
    const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.style.cssText = "display:block;width:100%"; return c; };
    const button = (act) => {
        const b = document.createElement("button");
        b.style.cssText = "background:#0b1622;color:#7fdbca;border:1px solid #7fdbca;padding:5px 10px;cursor:pointer;font:inherit;white-space:nowrap";
        b.onclick = () => { act(); b.blur(); };
        return b;
    };
    let own = fitted, at = (9853.56 - FROM) / (TO - FROM), frame = 0;
    const chart = sheet(W, H), rest = sheet(W, R), eye = sheet(150, 150), head = div("font-size:17px;font-weight:bold;margin-top:6px"), why = div(), nums = div("flex:1;font-size:12px;opacity:0.85");
    eye.style.width = "110px";
    eye.style.height = "110px";
    const gravity = button(() => rules((law + 1) % THEIR_LAWS.length, space)), dims = button(() => rules(law, (space + 1) % THEIR_SPACES.length));
    const numbers = button(() => { own = !own; show(); }), play = button(() => {
        if (frame) {
            stop();
            show();
            return;
        }
        let last = 0;
        at = 0;
        const tick = (now) => { at = Math.min(1, at + (last ? Math.max(0, now - last) / 14000 : 0)); last = now; frame = at < 1 ? requestAnimationFrame(tick) : 0; moment(); };
        frame = requestAnimationFrame(tick);
        moment();
    }), shut = button(() => gone());
    shut.textContent = "CLOSE";
    const time = document.createElement("input");
    time.type = "range";
    time.min = "0";
    time.max = "1000";
    time.style.cssText = "flex:1;min-width:120px";
    time.setAttribute("aria-label", "Night of the real star");
    time.oninput = () => { stop(); at = Number(time.value) / 1000; moment(); };
    const stop = () => { cancelAnimationFrame(frame); frame = 0; };
    const top = div("display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px");
    const weigh = openWeigh();
    weigh.el.style.display = "none";
    let weighing = false;
    const strong = button(() => {
        weighing = !weighing;
        stop();
        for (const el of [title, chart, rest, when, head, why, low, source, numbers])
            el.style.display = weighing ? "none" : el === when || el === low ? "flex" : el === chart || el === rest ? "block" : "";
        weigh.el.style.display = weighing ? "" : "none";
        show();
    });
    top.append(gravity, dims, numbers, strong, shut);
    const when = div("display:flex;gap:8px;align-items:center;margin-top:6px");
    when.append(play, time);
    const low = div("display:flex;gap:12px;margin-top:8px");
    low.append(eye, nums);
    const title = div("margin-bottom:6px");
    title.innerHTML = `<b style="font-size:17px;color:#ffd278">A REAL STAR: OGLE-2022-BLG-0288</b><br>Something heavy passed in front of it in 2022. Gold: ${DATA.length} real readings by the OGLE telescope, Chile (Udalski et al. 2015). Green: what this universe predicts.`;
    const source = div("font-size:11px;opacity:0.7;margin-top:6px");
    source.textContent = "Source: OGLE Early Warning System; Acta Astron. 65, 1. Model: a point-like star moving straight past one mass, weak bending; all rules bend equally at the ring (our choice).";
    box.append(title, top, weigh.el, chart, rest, when, head, why, low, source);
    parent.append(box);
    const x = (t) => (t - FROM) / (TO - FROM) * W;
    const moment = () => {
        const [, k] = THEIR_LAWS[law], n = THEIR_SPACES[space] - 2, f = judge(k, n, own), o = fitStar(1, 1), now = FROM + at * (TO - FROM);
        const line = (t) => predict(f, t, k, n);
        const times = Array.from({ length: 601 }, (_, i) => FROM + i / 600 * (TO - FROM));
        const max = Math.max(9, ...times.map(line)) * 1.1, y = (v) => H - 6 - (H - 20) * Math.log(Math.max(0.9, v) / 0.9) / Math.log(max / 0.9);
        const g = chart.getContext("2d");
        g.clearRect(0, 0, W, H);
        g.font = "11px monospace";
        for (const v of [1, 2, 4, 8, 16])
            if (v < max) {
                g.fillStyle = "#1d2b38";
                g.fillRect(0, y(v), W, 1);
                g.fillStyle = "#7d909e";
                g.fillText(`×${v}`, 2, y(v) - 2);
            }
        const curve = (fit, colour) => {
            g.strokeStyle = colour;
            g.beginPath();
            times.forEach((t, i) => { if (i)
                g.lineTo(x(t), y(fit(t)));
            else
                g.moveTo(x(t), y(fit(t))); });
            g.stroke();
        };
        if (k !== 1 || n !== 1)
            curve((t) => predict(o, t, 1, 1), "#6b7280");
        curve(line, "#8dffc8");
        g.fillStyle = "#ffd278";
        DATA.forEach(([t], i) => { if (t > FROM && t < TO)
            g.fillRect(x(t) - 2, y(flux[i]) - 2, 4, 4); });
        g.fillStyle = "#fff";
        g.fillRect(x(now), 14, 1, H - 20);
        g.fillStyle = "#7d909e";
        g.fillText(`BRIGHTNESS against normal, log scale, ${day(FROM)} to ${day(TO)}`, 40, 11);
        const h = rest.getContext("2d"), off = DATA.map(([t], i) => flux[i] / line(t) - 1);
        const span = Math.max(0.03, ...off.map(Math.abs)) * 1.1, z = (v) => R / 2 - v / span * (R / 2 - 2);
        h.clearRect(0, 0, W, R);
        h.font = "11px monospace";
        h.fillStyle = "#1f4a3d";
        h.fillRect(0, z(2 * WOBBLE), W, z(-2 * WOBBLE) - z(2 * WOBBLE));
        h.fillStyle = "#566a78";
        h.fillRect(0, R / 2, W, 1);
        h.fillStyle = holds(f.miss) ? "#ffd278" : "#ff7a66";
        DATA.forEach(([t], i) => { if (t > FROM && t < TO)
            h.fillRect(x(t) - 2, z(off[i]) - 2, 4, 4); });
        h.fillStyle = "#7d909e";
        h.fillText(`MISS: real minus predicted (edge ±${pc(span)}, green band = wobble)`, 2, 11);
        const e = eye.getContext("2d"), u = sourceAt(f, now), across = (now - f.t0) / f.tE, ux = across / u, uy = f.u0 / u, S = 36, c = 75;
        e.fillStyle = "#02060c";
        e.fillRect(0, 0, 150, 150);
        e.strokeStyle = "#35566a";
        e.setLineDash([3, 4]);
        e.beginPath();
        e.arc(c, c, S, 0, 2 * Math.PI);
        e.stroke();
        e.setLineDash([]);
        e.fillStyle = "#666";
        e.beginPath();
        e.arc(c, c, 4, 0, 2 * Math.PI);
        e.fill();
        e.strokeStyle = "#8a8f99";
        e.beginPath();
        e.arc(c + S * across, c - S * f.u0, 5, 0, 2 * Math.PI);
        e.stroke();
        e.fillStyle = "#7d909e";
        e.font = "11px monospace";
        if (Math.abs(across) > 2.2)
            e.fillText(across < 0 ? "\u2190 star still far" : "star long gone \u2192", 10, 140);
        e.fillStyle = "#ffd278";
        for (const [r, m] of starImages(u, k, n)) {
            e.beginPath();
            e.arc(c + S * r * ux, c - S * r * uy, Math.min(16, 5 * Math.sqrt(m)), 0, 2 * Math.PI);
            e.fill();
        }
        const seen = line(now);
        nums.innerHTML = `<b>${day(now)}: predicted ×${seen.toFixed(2)}</b><br>Left: the view no telescope could resolve. Ring = dashed, true star = grey outline, what arrives = gold. The telescope records only the total.<br>` +
            (k === 0 ? "Nothing fitted can make a flare here." : `<b style="color:#ffd278">Fitted to the readings${own ? ", for this universe" : ", under our rules"}:</b> peak ${day(f.t0)}, ${f.tE.toFixed(1)} days to cross the ring, closest pass ${f.u0.toFixed(3)} ring radii, ${pc(f.fs / (f.fs + f.fb))} of the light from the lensed star. A match is partly by construction; the shape is the test.`) +
            `<br>No readings from 1 to 4 Oct, so the height of the peak was never measured.`;
        time.value = String(Math.round(at * 1000));
        play.textContent = frame ? "STOP" : "PLAY THE NIGHTS";
    };
    const show = () => {
        const [name, k] = THEIR_LAWS[law], dim = THEIR_SPACES[space], [a, b] = verdictText(k, dim - 2, own);
        gravity.textContent = `GRAVITY: ${name}`;
        dims.textContent = `SPACE: ${dim}D`;
        numbers.textContent = own ? "NUMBERS: THEIR OWN BEST" : "NUMBERS: FITTED TO OURS";
        head.textContent = a;
        why.textContent = b;
        head.style.color = holds(judge(k, dim - 2, own).miss) ? "#8dffc8" : "#ff7a66";
        strong.textContent = weighing ? "BACK TO THE FLARE" : "HOW STRONG?";
        weigh.draw(law, dim);
        moment();
    };
    show();
    return { set: (l, s) => { if (l !== law || s !== space) {
            law = l;
            space = s;
            show();
        } }, close: () => { stop(); box.remove(); } };
}
