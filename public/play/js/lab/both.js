// ONE NUMBER FOR BOTH: turn g† and judge the changed law on galaxies and clusters at once.
import { changed } from "./galaxy.js";
import { GALAXIES, LINE, seen, judged } from "./every.js";
import { CLUSTERS, miss, path, DT, STEPS } from "./cluster.js";
// Fixed before results: g† from 1/4 to 16 times published in quarter-doublings, 10% lines, "holds both" = at least half of each.
export const LOW = -8, HIGH = 16;
export const times = (step) => 2 ** (step / 4);
export const galaxyMiss = (g, k) => {
    const d = g.rows.filter(judged).map((p) => changed(p[0], seen(g, p[0], 0), k) / p[1] - 1);
    return 100 * Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length);
};
export const tally = (k) => [
    GALAXIES.filter((g) => galaxyMiss(g, k) <= LINE).length, CLUSTERS.filter((_, i) => miss(i, 2, k) <= LINE).length
];
export const holdsBoth = ([g, c]) => g >= GALAXIES.length / 2 && c >= CLUSTERS.length / 2;
export function openBoth(parent, gone) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:70;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:8px;overflow:auto";
    c.width = 960;
    c.height = 500;
    c.style.cssText = "width:min(960px,100%,118vh);border:1px solid #24405a;flex:none;cursor:pointer";
    bar.style.cssText = "display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.35;text-align:center";
    const sweep = Array.from({ length: HIGH - LOW + 1 }, (_, i) => tally(times(LOW + i)));
    let step = 0, galaxy = -1, cluster = -1, frame = 0, began = performance.now(), paths = [];
    const dial = document.createElement("input");
    dial.type = "range";
    dial.min = `${LOW}`;
    dial.max = `${HIGH}`;
    dial.value = "0";
    dial.style.width = "420px";
    dial.setAttribute("aria-label", "g†");
    const button = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "font:13px system-ui,sans-serif;padding:6px 10px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { act(); b.blur(); };
        bar.append(b);
        return b;
    };
    bar.append(dial);
    button("AS MEASURED", () => { dial.value = "0"; turn(); });
    const back = button("BACK TO BOTH", () => { galaxy = cluster = -1; label(); });
    const close = () => { cancelAnimationFrame(frame); root.remove(); gone(); };
    button("CLOSE (Esc)", close);
    const label = () => {
        const k = times(step), [g, n] = sweep[step - LOW], won = sweep.filter(holdsBoth).length;
        back.style.display = galaxy < 0 && cluster < 0 ? "none" : "";
        const inside = galaxy >= 0 ? `<br><b>${GALAXIES[galaxy].name}: misses by ${galaxyMiss(GALAXIES[galaxy], k).toFixed(0)}%.</b> Bright stars move as this law says; faint ones as measured.`
            : cluster >= 0 ? `<br><b>${CLUSTERS[cluster][0]}: misses by ${miss(cluster, 2, k).toFixed(0)}%.</b> Gas let go at the measured speed; the dashed ring is where it should stay.` : "<br>Click a galaxy or a cluster to step inside.";
        text.innerHTML = `<b style="font-size:16px">g† × ${k.toFixed(2)}: ${g} of ${GALAXIES.length} galaxies and ${n} of ${CLUSTERS.length} clusters survive.</b> ${step === 0 ? "This is the measured value." : "This is a chosen number, not a measured one."}<br>` +
            (won ? `${won} of ${sweep.length} settings keep at least half of each.` : `<b style="color:#ff7a66">None of the ${sweep.length} settings keeps at least half of each.</b>`) +
            ` Galaxies peak at ${Math.max(...sweep.map((v) => v[0]))}; where clusters do best (${Math.max(...sweep.map((v) => v[1]))}), only ${sweep.reduce((a, v) => v[1] > a[1] ? v : a)[0]} galaxies survive.` + inside +
            `<div style="font-size:11px;opacity:0.7;margin-top:3px">SPARC galaxies as published and 12 X-COP clusters (Eckert et al. 2019), 10% lines. Range and "half of each" were fixed before results and are our choices. No error bars in these verdicts.</div>`;
    };
    const turn = () => { step = Number(dial.value); paths = CLUSTERS.map((_, i) => path(i, 2, times(step))); began = performance.now(); label(); };
    dial.oninput = turn;
    const draw = () => {
        const g = c.getContext("2d"), t = (performance.now() - began) / 1000, n = Math.floor(t / 4 * 2 * Math.PI / DT) % (STEPS + 1), k = times(step);
        const say = (s, x, y, ink = "#e8f1ff") => { g.fillStyle = ink; g.fillText(s, x, y); };
        const dot = (x, y, ink, s = 3) => { g.fillStyle = ink; g.fillRect(x - s / 2, y - s / 2, s, s); };
        const gas = (i, cx, cy, size, dots) => {
            g.strokeStyle = "rgba(255,255,255,0.35)";
            g.setLineDash([4, 4]);
            g.beginPath();
            g.arc(cx, cy, size, 0, 7);
            g.stroke();
            g.setLineDash([]);
            const [x, y] = paths[i][n], ink = miss(i, 2, k) <= LINE ? "#7fdbca" : "#ff6b7a";
            for (let d = 0; d < dots; d++) {
                const a = d / dots * 2 * Math.PI;
                dot(cx + (x * Math.cos(a) - y * Math.sin(a)) * size, cy + (x * Math.sin(a) + y * Math.cos(a)) * size, ink);
            }
        };
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, 960, 500);
        g.font = "13px system-ui,sans-serif";
        g.textAlign = "center";
        if (galaxy >= 0) {
            const p = GALAXIES[galaxy].rows.filter(judged), far = p[p.length - 1], ink = galaxyMiss(GALAXIES[galaxy], k) <= LINE ? "#7fdbca" : "#ff6b7a";
            for (const [r, v] of p) {
                const R = 220 * r / far[0], law = changed(r, seen(GALAXIES[galaxy], r, 0), k), pace = t * far[0] / far[1] / r;
                for (let d = 0; d < 24; d++) {
                    const a = d * Math.PI / 12 + pace * v, b = d * Math.PI / 12 + pace * law;
                    dot(480 + R * Math.cos(a), 250 + R * Math.sin(a), "rgba(255,255,255,0.3)", 4);
                    dot(480 + R * Math.cos(b), 250 + R * Math.sin(b), ink, 4);
                }
            }
        }
        else if (cluster >= 0)
            gas(cluster, 480, 250, 130, 72);
        else {
            say(`${GALAXIES.length} GALAXIES`, 240, 172);
            say(`${CLUSTERS.length} CLUSTERS`, 720, 172);
            GALAXIES.forEach((q, i) => dot(24 + i % 14 * 32, 192 + Math.floor(i / 14) * 28, galaxyMiss(q, k) <= LINE ? "#7fdbca" : "#ff6b7a", 11));
            CLUSTERS.forEach((_, i) => gas(i, 540 + i % 3 * 180, 220 + Math.floor(i / 3) * 78, 20, 18));
            // the whole dial at a glance: share surviving at every setting
            const X = (s) => 60 + (s - LOW) / (HIGH - LOW) * 840;
            [[GALAXIES.length, "#ffd278"], [CLUSTERS.length, "#5ad1ff"]].forEach(([of, ink], j) => {
                g.strokeStyle = ink;
                g.beginPath();
                sweep.forEach((v, i) => g[i ? "lineTo" : "moveTo"](X(LOW + i), 135 - v[j] / of * 110));
                g.stroke();
            });
            g.strokeStyle = "rgba(255,255,255,0.3)";
            g.setLineDash([3, 5]);
            g.beginPath();
            g.moveTo(60, 80);
            g.lineTo(900, 80);
            g.moveTo(X(step), 20);
            g.lineTo(X(step), 135);
            g.stroke();
            g.setLineDash([]);
            say("share of galaxies surviving", 170, 16, "#ffd278");
            say("share of clusters surviving", 790, 16, "#5ad1ff");
            say("half", 930, 84);
            say("× 0.25", 60, 152);
            say("× 1", X(0), 152);
            say("× 16", 900, 152);
        }
        frame = requestAnimationFrame(draw);
    };
    c.onclick = (e) => {
        if (galaxy >= 0 || cluster >= 0)
            return;
        const b = c.getBoundingClientRect(), x = (e.clientX - b.left) * 960 / (b.width || 960), y = (e.clientY - b.top) * 500 / (b.height || 500);
        const gx = Math.round((x - 24) / 32), gy = Math.round((y - 192) / 28), cx = Math.round((x - 540) / 180), cy = Math.round((y - 220) / 78);
        if (gx >= 0 && gx < 14 && gy >= 0 && gy * 14 + gx < GALAXIES.length)
            galaxy = gy * 14 + gx;
        else if (cx >= 0 && cx < 3 && cy >= 0 && cy < 4)
            cluster = cy * 3 + cx;
        began = performance.now();
        label();
    };
    root.append(c, bar, text);
    parent.append(root);
    turn();
    draw();
    return () => { if (galaxy >= 0 || cluster >= 0)
        back.click();
    else
        close(); };
}
