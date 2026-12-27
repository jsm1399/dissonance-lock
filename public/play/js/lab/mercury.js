// THEIR SOLAR SYSTEM: change how gravity's pull falls with distance (space dimensions, as in THEIR SPACE),
// then ride Mercury and see whether its orbit stays where it was measured.
// Measured numbers: Park et al. 2017, AJ 153, 121 (ranging to MESSENGER): total precession 575.3100 ± 0.0015
// arcsec a century, of which Einstein's part is 42.9799; a = 5.79e7 km, e = 0.2056.
// Extra precession from a pull falling as 1/r^(2+eps): 2π eps (1 − √(1−e²)) / e² radians a lap, which follows
// from the central-force formula of Adkins & McDonnell (arXiv gr-qc/0702015, eq. 29).
export const TOTAL = 575.31, TOTAL_ERR = 0.0015, EINSTEIN = 42.9799, OTHERS = TOTAL - EINSTEIN;
export const E = 0.2056, AXIS = 5.79e10;
const GM = 1.32712440018e20, ARCSEC = 206264.806;
export const PERIOD_DAYS = 2 * Math.PI * Math.sqrt(AXIS ** 3 / GM) / 86400;
/** laps in a century */
export const LAPS = 36525 / PERIOD_DAYS;
/** our pass line: two error bars of the measured total */
export const ALLOWED = 2 * TOTAL_ERR;
/** space dimensions for the pull, as dims − 3 */
export const PULLS = [
    ["2", -1], ["2.999", -1e-3], ["3 − 10⁻⁸", -1e-8], ["3 − 10⁻¹⁰", -1e-10], ["3 − 10⁻¹²", -1e-12],
    ["EXACTLY 3 (OURS)", 0],
    ["3 + 10⁻¹²", 1e-12], ["3 + 10⁻¹¹", 1e-11], ["3 + 10⁻¹⁰", 1e-10], ["3 + 10⁻⁸", 1e-8], ["3.001", 1e-3], ["4", 1],
];
export const OUR_PULL = 5;
/** a whole other number of dimensions: too different to treat as a small turn of our orbit */
export const whole = (i) => Math.abs(PULLS[i][1]) === 1;
/** arcseconds a century added to the precession, for a small change eps */
export const extra = (eps) => 2 * Math.PI * eps * (1 - Math.sqrt(1 - E * E)) / (E * E) * LAPS * ARCSEC;
export const passes = (i) => !whole(i) && Math.abs(extra(PULLS[i][1])) <= ALLOWED;
/** Sun and Mercury alone, launched at our closest point with our speed, pull matched to ours at the average distance */
export function path(eps, laps = 12) {
    let x = 1 - E, y = 0, vx = 0, vy = Math.sqrt((1 + E) / (1 - E)), t = 0, kept = 0, fell = false;
    const pull = () => { const r = Math.hypot(x, y), k = -1 / r ** (3 + eps); return [k * x, k * y]; };
    let [ax, ay] = pull();
    const pts = [[x, y, 0]];
    while (t < laps * 2 * Math.PI) {
        const dt = 0.002 * Math.min(1, Math.hypot(x, y)) ** 1.5;
        x += vx * dt + ax * dt * dt / 2;
        y += vy * dt + ay * dt * dt / 2;
        const [bx, by] = pull();
        vx += (ax + bx) * dt / 2;
        vy += (ay + by) * dt / 2;
        ax = bx;
        ay = by;
        t += dt;
        fell = Math.hypot(x, y) < 0.05;
        if (fell || t - kept >= 0.02) {
            pts.push([x, y, t]);
            kept = t;
        }
        if (fell)
            break;
    }
    return { pts, fell };
}
/** angle (radians) the closest point moves in one lap, read off a computed path */
export function swing(p) {
    const r = p.pts.map(([x, y]) => Math.hypot(x, y));
    for (let i = 1; i < r.length - 1; i++)
        if (r[i] < r[i - 1] && r[i] <= r[i + 1]) {
            // fit a parabola through the three points so the minimum is not tied to the sampling
            const d = (r[i - 1] - r[i + 1]) / (2 * (r[i - 1] - 2 * r[i] + r[i + 1]) || 1), j = i + (d < 0 ? -1 : 1);
            const a = Math.atan2(p.pts[i][1], p.pts[i][0]), b = Math.atan2(p.pts[j][1], p.pts[j][0]);
            return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.abs(d);
        }
    return 0;
}
const num = (v) => {
    const a = Math.abs(v);
    if (a >= 100)
        return Math.round(a).toLocaleString("en-US");
    return a >= 1 ? a.toFixed(1) : String(Number(a.toPrecision(2)));
};
export function verdict(i) {
    const eps = PULLS[i][1];
    if (whole(i)) {
        const p = path(eps, eps > 0 ? 3 : 2);
        if (p.fell)
            return { state: "fail", word: "MERCURY FALLS", line: `Mercury spirals into the Sun in ${Math.round(p.pts[p.pts.length - 1][2] / (2 * Math.PI) * PERIOD_DAYS)} days.` };
        return { state: "fail", word: "THE ORBIT COMES APART", line: `Mercury's closest point swings ${Math.round(Math.abs(swing(p)) * 180 / Math.PI)}° every lap. Ours moves about 1.4″.` };
    }
    const x = extra(eps), way = x > 0 ? "further" : "less";
    if (eps === 0)
        return { state: "pass", word: "HOLDS", line: "Mercury's orbit turns as measured." };
    if (passes(i))
        return { state: "pass", word: "HOLDS", line: `It would turn ${num(x)}″ a century ${way} than ours: too little to tell apart (we allow ${ALLOWED}″).` };
    const off = Math.abs(x) > 3600 ? `${num(x / 3600)}°` : `${num(x)}″`;
    return { state: "fail", word: "DRIFTS", line: `Mercury's orbit would turn ${off} a century ${way} than measured: ${num(x / TOTAL_ERR)} error bars.` };
}
/** how long to watch and how much bigger to draw the drift, so a measurable one can be seen */
export function scale(i) {
    const big = Math.max(Math.abs(extra(PULLS[i][1])), ALLOWED), m = 0.7 / (big * 10 / ARCSEC);
    return m < 1 ? { magnify: 1, years: 100 } : { magnify: Number(m.toPrecision(2)), years: 1000 };
}
/** drawn angle (radians) after `years`, for a turn of `rate` arcseconds a century */
export const drawn = (rate, years, magnify) => rate * years / 100 / ARCSEC * magnify;
/** where a body on our ellipse is, at mean anomaly m (closest point on +x) */
export function kepler(m) {
    let u = m;
    for (let i = 0; i < 6; i++)
        u -= (u - E * Math.sin(u) - m) / (1 - E * Math.cos(u));
    return [Math.cos(u) - E, Math.sqrt(1 - E * E) * Math.sin(u)];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** fixed directions for the background stars */
const SKY = Array.from({ length: 500 }, (_, i) => {
    const z = 1 - 2 * (i + 0.5) / 500, a = i * 2.399963, s = Math.sqrt(1 - z * z);
    return [s * Math.cos(a), s * Math.sin(a), z];
});
const W = 960, H = 500, F = 600;
export function openMercury(parent, from, gone, changed) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:8px;padding:8px;overflow:auto";
    c.width = W;
    c.height = H;
    c.style.cssText = "width:min(960px,100%,110vh);border:1px solid #24405a;flex:none;cursor:grab;touch-action:none";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.4;text-align:center";
    let pull = from, riding = true, began = performance.now(), entered = began, frame = 0, yaw = 0, held = null;
    let v = verdict(pull), s = scale(pull), p = whole(pull) ? path(PULLS[pull][1]) : null;
    const button = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "font:13px system-ui,sans-serif;padding:7px 12px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { act(); b.blur(); };
        bar.append(b);
        return b;
    };
    const set = (i) => {
        pull = Math.max(0, Math.min(PULLS.length - 1, i));
        changed(pull);
        v = verdict(pull);
        s = scale(pull);
        p = whole(pull) ? path(PULLS[pull][1]) : null;
        began = performance.now();
        label();
    };
    button("FEWER DIMENSIONS", () => set(pull - 1));
    button("MORE DIMENSIONS", () => set(pull + 1));
    button("BACK TO OURS", () => set(OUR_PULL));
    const view = button("", () => { riding = !riding; yaw = 0; entered = performance.now(); label(); });
    button("START AGAIN", () => { began = performance.now(); });
    const close = () => { cancelAnimationFrame(frame); root.remove(); gone(); };
    button("CLOSE (Esc)", close);
    const label = () => {
        view.textContent = riding ? "LOOK FROM ABOVE" : "RIDE MERCURY";
        const more = whole(pull) ? 0 : extra(PULLS[pull][1]);
        const added = whole(pull) ? "" : more === 0 ? " Your dimensions add nothing." : ` Your dimensions add ${more < 0 ? "−" : ""}${num(more)}″.`;
        text.innerHTML = `<b style="font-size:17px;color:${v.state === "pass" ? "#8dffc8" : "#ff7a66"}">${v.line}</b><br>` +
            `Measured: Mercury's closest point turns ${TOTAL.toFixed(4)} ± ${TOTAL_ERR}″ a century (ranging to NASA's MESSENGER; Park et al. 2017). The planets, the Sun's flattening and its spin give ${OTHERS.toFixed(4)}″, Einstein ${EINSTEIN}″.${added}<br>` +
            `Overall gravity strength cannot be tested by orbits: it only appears multiplied by the Sun's mass, which is itself measured from orbits.` +
            `<div style="font-size:11px;opacity:0.7;margin-top:4px">${whole(pull) ? "Drawn: the Sun and Mercury only, launched from our closest point at our speed, the pull matched to ours at the average distance." : "Only the way the pull falls off is changed; Einstein's and the planets' parts are kept as ours. A full refit of the data could soak up part of a small change, so the true limit is looser than ours."} In-between dimensions are a mathematical dial, not a known thing. These change the pull at all distances; they are not LEAK DIMENSIONS. Sizes and Mercury's lap speed are not to scale.</div>`;
    };
    c.onpointerdown = (e) => { held = e.clientX; c.setPointerCapture?.(e.pointerId); };
    c.onpointerup = () => { held = null; };
    c.onpointermove = (e) => { if (held === null)
        return; yaw -= (e.clientX - held) * 0.005; held = e.clientX; };
    const paint = (now) => {
        if (!root.isConnected)
            return;
        const g = c.getContext("2d"), t = Math.max(0, now - began) / 1000, colour = v.state === "pass" ? "#8dffc8" : "#ff7a66";
        // where the real Mercury is, where yours is, and how far the watch has run
        const real = kepler((t * 1.05) % (2 * Math.PI));
        let mine, turn = 0, years = 0, trail = [], fallen = false;
        if (p) {
            const last = p.pts[p.pts.length - 1][2], rate = p.fell ? last / 7 : 2.1, clock = Math.min(last, t * rate);
            let n = 0;
            while (n < p.pts.length - 1 && p.pts[n + 1][2] <= clock)
                n++;
            mine = [p.pts[n][0], p.pts[n][1]];
            fallen = p.fell && n === p.pts.length - 1;
            trail = p.pts.slice(Math.max(0, n - 1400), n + 1).map(([x, y]) => [x, y]);
            years = clock / (2 * Math.PI) * PERIOD_DAYS / 365.25;
        }
        else {
            years = s.years * Math.min(1, t / 16);
            turn = drawn(extra(PULLS[pull][1]), years, s.magnify);
            const spin = (q) => [q[0] * Math.cos(turn) - q[1] * Math.sin(turn), q[0] * Math.sin(turn) + q[1] * Math.cos(turn)];
            mine = spin(real);
            trail = Array.from({ length: 181 }, (_, i) => spin(kepler(i * Math.PI / 90)));
        }
        // the camera: swoops from high above to just behind your Mercury
        const far = Math.hypot(...mine) || 1, out = [mine[0] / far, mine[1] / far];
        const cy = Math.cos(yaw), sy = Math.sin(yaw), side = [out[0] * cy - out[1] * sy, out[0] * sy + out[1] * cy];
        const k0 = Math.min(1, Math.max(0, now - entered) / 2200), k = k0 * k0 * (3 - 2 * k0), near = riding ? k : 1 - k;
        const eye = mix([0, -0.01, 3.7], [side[0] * (far + 0.65), side[1] * (far + 0.65), 0.5], near);
        // aim a little short of the Sun, so your own Mercury is in the picture
        const ahead = unit(sub([side[0] * far * 0.3 * near, side[1] * far * 0.3 * near, 0], eye)), up = mix([0, 1, 0], [0, 0, 1], near);
        const right = unit(cross(ahead, up)), over = cross(right, ahead);
        const see = (q) => {
            const d = sub(q, eye), z = dot(d, ahead);
            return z < 0.04 ? null : [W / 2 + F * dot(d, right) / z, H / 2 + F * dot(d, over) / z * -1, z];
        };
        const line = (q, ink, width, dash = []) => {
            g.strokeStyle = ink;
            g.lineWidth = width;
            g.setLineDash(dash);
            g.beginPath();
            let pen = false;
            for (const [x, y] of q) {
                const at = see([x, y, 0]);
                if (!at) {
                    pen = false;
                    continue;
                }
                if (pen)
                    g.lineTo(at[0], at[1]);
                else
                    g.moveTo(at[0], at[1]);
                pen = true;
            }
            g.stroke();
            g.setLineDash([]);
        };
        const ball = (q, size, ink, solid = true) => {
            const at = see([q[0], q[1], 0]);
            if (!at)
                return;
            g.beginPath();
            g.arc(at[0], at[1], Math.max(3, F * size / at[2]), 0, 2 * Math.PI);
            if (solid) {
                g.fillStyle = ink;
                g.fill();
            }
            else {
                g.strokeStyle = ink;
                g.lineWidth = 2;
                g.stroke();
            }
        };
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, W, H);
        g.fillStyle = "#8fa6c0";
        for (const q of SKY) {
            const z = dot(q, ahead);
            if (z > 0.3)
                g.fillRect(W / 2 + F * dot(q, right) / z, H / 2 - F * dot(q, over) / z, 1.6, 1.6);
        }
        for (const r of [0.25, 0.5, 0.75, 1, 1.25, 1.5])
            line(Array.from({ length: 91 }, (_, i) => [r * Math.cos(i * Math.PI / 45), r * Math.sin(i * Math.PI / 45)]), "#101d2e", 1);
        if (!p) {
            // the fan of directions the measurement still allows for the closest point
            const half = drawn(ALLOWED, years, s.magnify), tip = (i) => { const a = -half + i * half / 12; return [1.45 * Math.cos(a), 1.45 * Math.sin(a), 0]; };
            g.fillStyle = "rgba(255,210,120,0.18)";
            for (let i = 0; i < 24; i++) {
                const a = see([0, 0, 0]), b = see(tip(i)), d = see(tip(i + 1));
                if (a && b && d) {
                    g.beginPath();
                    g.moveTo(a[0], a[1]);
                    g.lineTo(b[0], b[1]);
                    g.lineTo(d[0], d[1]);
                    g.closePath();
                    g.fill();
                }
            }
        }
        line(trail, colour, 3);
        if (!p)
            line([[0, 0], [1.45 * Math.cos(turn), 1.45 * Math.sin(turn)]], colour, 3);
        line(Array.from({ length: 181 }, (_, i) => kepler(i * Math.PI / 90)), "#e8f1ff", 1.5, [7, 6]);
        line([[0, 0], [1.45, 0]], "#e8f1ff", 1, [3, 6]);
        g.globalAlpha = 0.25;
        ball([0, 0], 0.11, "#ffb347");
        g.globalAlpha = 1;
        ball([0, 0], 0.06, "#ffd278");
        ball(real, 0.022, "#e8f1ff", false);
        if (!fallen)
            ball(mine, 0.022, colour);
        else
            ball([0, 0], 0.09 + 0.02 * Math.sin(t * 9), "#ff7a66", false);
        const say = (words, x, y, ink, size, align = "left") => { g.fillStyle = ink; g.font = `${size}px system-ui,sans-serif`; g.textAlign = align; g.fillText(words, x, y); };
        say(`PULL IN ${PULLS[pull][0]} DIMENSIONS`, 18, 32, "#e8f1ff", 20);
        say(years < 20 ? `${years.toFixed(2)} years watched` : `${Math.round(years).toLocaleString("en-US")} years watched`, 18, 58, "#ffd278", 16);
        say(v.word, W - 18, 34, colour, 24, "right");
        say("dashed white: the real Mercury, as measured", W - 18, 60, "#e8f1ff", 13, "right");
        say(fallen ? "yours: gone into the Sun" : "solid colour: yours", W - 18, 80, colour, 13, "right");
        if (!p) {
            say("gold fan: what the measurement allows", W - 18, 100, "#ffd278", 13, "right");
            say(s.magnify === 1 ? "turning drawn at true size" : `turning drawn ${s.magnify.toLocaleString("en-US")} times bigger`, W - 18, 120, "#ffd278", 13, "right");
        }
        frame = requestAnimationFrame(paint);
    };
    root.append(c, bar, text);
    parent.append(root);
    label();
    frame = requestAnimationFrame(paint);
    return close;
}
