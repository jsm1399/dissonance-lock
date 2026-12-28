import { openBoth } from "./both.js";
// OUTSIDE ITS HOME: the three galaxy rules judged on 12 galaxy clusters.
// Data: Eckert et al. 2019, A&A 621, A40, Table 2 (X-COP): hydrostatic M500 (1e14 suns) ± error, gas fraction ± error.
export const CLUSTERS = [
    ["A1644", 3.48, 0.2, 0.128, 0.008], ["A1795", 4.63, 0.14, 0.139, 0.005], ["A2029", 8.65, 0.29, 0.141, 0.005], ["A2142", 8.95, 0.26, 0.158, 0.005],
    ["A2255", 5.26, 0.34, 0.153, 0.011], ["A2319", 7.31, 0.28, 0.189, 0.008], ["A3158", 4.26, 0.18, 0.145, 0.007], ["A3266", 8.8, 0.57, 0.132, 0.009],
    ["A644", 5.66, 0.48, 0.132, 0.012], ["A85", 5.65, 0.18, 0.15, 0.005], ["RXC1825", 4.08, 0.13, 0.133, 0.005], ["ZwCl1215", 7.66, 0.52, 0.106, 0.008],
];
// Fixed before results: stars 0.015 of the mass (the paper's value); dark matter in the cosmic share 0.156 x 0.938; line 10% on speed.
export const STAR = 0.015, SHARE = 0.156 * 0.938, LINES = [10, 20, 5];
export const RULES = ["VISIBLE MATTER ONLY", "DARK MATTER, COSMIC SHARE", "CHANGED LAW"];
const G = 6.674e-11, SUN = 1.989e30, CRIT = 9.204e-27, DAGGER = 1.2e-10;
export const radius = (i) => Math.cbrt(3 * CLUSTERS[i][1] * 1e14 * SUN / (4 * Math.PI * 500 * CRIT));
/** Pull at x radii, as a share of the measured pull at R500. Mass inside is held fixed beyond R500. */
export function pull(i, rule, x, k = 1) {
    const c = CLUSTERS[i], seen = c[3] + STAR, full = G * c[1] * 1e14 * SUN / radius(i) ** 2;
    if (rule === 0)
        return seen / x ** 2;
    if (rule === 1)
        return (seen + k * (seen / SHARE - seen)) / x ** 2;
    const g = seen * full / x ** 2;
    return g / (1 - Math.exp(-Math.sqrt(g / (k * DAGGER)))) / full;
}
/** Percent by which the rule's circling speed differs from the measured one. */
export const miss = (i, rule, k = 1) => 100 * Math.abs(Math.sqrt(pull(i, rule, 1, k)) - 1);
export const survivors = (rule, line = 10) => CLUSTERS.filter((_, i) => miss(i, rule) <= line).length;
export const typical = (rule) => { const m = CLUSTERS.map((_, i) => miss(i, rule)).sort((a, b) => a - b); return (m[5] + m[6]) / 2; };
export const DT = 0.02, STEPS = 943;
/** Gas launched sideways at the measured speed, moving under the rule's pull: [x, y] in radii. */
export function path(i, rule, k = 1) {
    let x = 1, y = 0, vx = 0, vy = 1;
    const out = [[x, y]];
    const kick = (h) => { const r = Math.hypot(x, y), a = pull(i, rule, r, k) / r; vx -= a * x * h; vy -= a * y * h; };
    for (let n = 0; n < STEPS; n++) {
        kick(DT / 2);
        x += vx * DT;
        y += vy * DT;
        kick(DT / 2);
        out.push([x, y]);
    }
    return out;
}
export function openClusters(parent, gone) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:8px;overflow:auto";
    c.width = 960;
    c.height = 540;
    c.style.cssText = "width:min(960px,100%,118vh);border:1px solid #24405a;flex:none;cursor:pointer";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.35;text-align:center";
    let rule = 2, line = 0, inside = -1, frame = 0, began = performance.now();
    let paths = CLUSTERS.map((_, i) => path(i, rule));
    const button = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "font:13px system-ui,sans-serif;padding:6px 10px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { act(); b.blur(); };
        bar.append(b);
        return b;
    };
    const holds = button("", () => { rule = (rule + 1) % 3; paths = CLUSTERS.map((_, i) => path(i, rule)); began = performance.now(); label(); });
    const lined = button("", () => { line = (line + 1) % LINES.length; label(); });
    button("LET GO AGAIN", () => { began = performance.now(); });
    const back = button("BACK TO ALL 12", () => { inside = -1; began = performance.now(); label(); });
    const close = () => { cancelAnimationFrame(frame); root.remove(); gone(); };
    let both = null;
    button("ONE NUMBER FOR BOTH", () => { both = openBoth(parent, () => { both = null; }); });
    button("CLOSE (Esc)", close);
    const label = () => {
        const L = LINES[line];
        holds.textContent = `HELD BY: ${RULES[rule]}`;
        lined.textContent = `PASS LINE: ${L}%`;
        back.style.display = inside < 0 ? "none" : "";
        const own = inside < 0 ? `<b style="font-size:16px">${RULES[rule]}: ${survivors(rule, L)} of 12 clusters hold their gas at the measured speed within ${L}% (typical miss ${typical(rule).toFixed(0)}%).</b><br>Click a cluster to step inside.`
            : `<b style="font-size:16px">${CLUSTERS[inside][0]}: measured circling speed ${Math.round(Math.sqrt(G * CLUSTERS[inside][1] * 1e14 * SUN / radius(inside)) / 1000)} km/s at ${(radius(inside) / 3.0857e22).toFixed(2)} Mpc.</b><br>` +
                RULES.map((n, k) => `${n}: misses by ${miss(inside, k).toFixed(0)}%`).join(" · ");
        text.innerHTML = own + `<br>${rule === 1 ? "The share comes from the early universe (Planck), not from these clusters, but the paper already showed they agree with it, so this is not a blind test." : rule === 2 ? "g† was measured on galaxies and is used here unchanged: a fair outside test." : "Gas and stars alone, under ordinary gravity."}` +
            `<div style="font-size:11px;opacity:0.7;margin-top:3px">12 X-COP clusters (Eckert et al. 2019). Measured masses assume the gas is at rest; the paper finds them about 6% low on average, and A2319 far more. Gas fractions from the paper, stars 1.5% of the mass. Mass inside R500 is held fixed for gas that moves beyond it. Small sample; the 10% line is our choice.</div>`;
    };
    const scene = (i, cx, cy, size, n, dots) => {
        const g = c.getContext("2d"), ok = miss(i, rule) <= LINES[line], big = radius(i) / 4e22, p = paths[i];
        const glow = g.createRadialGradient(cx, cy, 0, cx, cy, size * 1.3 * big);
        glow.addColorStop(0, "rgba(255,150,90,0.55)");
        glow.addColorStop(1, "rgba(120,60,200,0)");
        g.fillStyle = glow;
        g.fillRect(cx - size * 2, cy - size * 2, size * 4, size * 4);
        g.strokeStyle = "rgba(255,255,255,0.35)";
        g.setLineDash([4, 4]);
        g.beginPath();
        g.arc(cx, cy, size, 0, 7);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = ok ? "#7fdbca" : "#ff6b7a";
        for (let d = 0; d < dots; d++) {
            const a = d / dots * 2 * Math.PI, s = Math.sin(a), k = Math.cos(a);
            for (let t = 0; t < 6; t++) {
                const [x, y] = p[Math.max(0, n - t * 5)];
                g.globalAlpha = 1 - t / 6;
                g.fillRect(cx + (x * k - y * s) * size - 1.5, cy + (x * s + y * k) * size - 1.5, 3, 3);
            }
        }
        g.globalAlpha = 1;
    };
    const draw = () => {
        const g = c.getContext("2d"), n = Math.floor((performance.now() - began) / 4000 * 2 * Math.PI / DT) % (STEPS + 1);
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, 960, 540);
        g.font = "13px system-ui,sans-serif";
        g.textAlign = "center";
        if (inside < 0)
            CLUSTERS.forEach((q, i) => {
                const x = i % 4 * 240, y = Math.floor(i / 4) * 180;
                g.save();
                g.beginPath();
                g.rect(x, y, 240, 180);
                g.clip();
                scene(i, x + 120, y + 100, 34, n, 24);
                g.fillStyle = "#e8f1ff";
                g.fillText(`${q[0]} · miss ${miss(i, rule).toFixed(0)}%`, x + 120, y + 16);
                g.restore();
            });
        else {
            scene(inside, 480, 270, 110, n, 72);
            g.fillStyle = "#e8f1ff";
            g.fillText("Dashed ring: where the gas stays at the measured speed. Dots: the same gas let go under this rule.", 480, 526);
        }
        frame = requestAnimationFrame(draw);
    };
    c.onclick = (e) => {
        if (inside >= 0)
            return;
        const b = c.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) * 4 / (b.width || 960)), y = Math.floor((e.clientY - b.top) * 3 / (b.height || 540));
        if (x >= 0 && x < 4 && y >= 0 && y < 3) {
            inside = y * 4 + x;
            began = performance.now();
            label();
        }
    };
    root.append(c, bar, text);
    parent.append(root);
    label();
    draw();
    return () => { if (both)
        both();
    else if (inside >= 0)
        back.click();
    else
        close(); };
}
