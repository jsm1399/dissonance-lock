// THE WHOLE VERDICT: one rule set judged against galaxies, clusters and Mercury at once.
import { GALAXIES, LINE, scores, openEvery } from "./every.js";
import { doubted } from "./doubt.js";
import { CLUSTERS, miss, path as gasPath, DT, STEPS } from "./cluster.js";
import { PULLS, path as orbit, verdict as mercury, openMercury } from "./mercury.js";
import { HELD, AMOUNTS } from "./galaxy.js";
/** galaxies and clusters assume a three-dimensional pull: changes of 0.001 or more are not judged there */
export const judgeable = (pull) => Math.abs(PULLS[pull][1]) < 1e-3;
export function judgeAll(u) {
    const unjudged = (name, why) => ({ name, state: "open", word: "NOT JUDGED", lines: [why] });
    const other = `This test assumes a pull in 3 dimensions, not ${PULLS[u.pull][0]}.`;
    const galaxies = () => {
        if (!judgeable(u.pull))
            return unjudged("GALAXIES", other);
        if (u.held === 1)
            return unjudged("GALAXIES", "Each dark halo is fitted to the very curve it would be judged on.");
        const k = AMOUNTS[u.amount][1], of = GALAXIES.length;
        const strict = scores(u.held, u.amount, 0).filter((s) => s.rms <= LINE).length;
        const roomy = doubted(u.held, u.amount, 0).filter((s) => s.rms <= LINE).length;
        const a = strict >= of / 2, b = roomy >= of / 2;
        return { name: "GALAXIES", state: a && b ? "pass" : a || b ? "open" : "fail", word: a && b ? "SURVIVES" : a || b ? "CANNOT TELL" : "BREAKS",
            lines: [`As published: ${strict} of ${of} within ${LINE}%.`, `With measurement doubt: ${roomy} of ${of}.`] };
    };
    const clusters = () => {
        if (!judgeable(u.pull))
            return unjudged("CLUSTERS", other);
        const of = CLUSTERS.length, n = CLUSTERS.filter((_, i) => miss(i, u.held, AMOUNTS[u.amount][1]) <= LINE).length;
        return { name: "CLUSTERS", state: n >= of / 2 ? "pass" : "fail", word: n >= of / 2 ? "SURVIVES" : "BREAKS",
            lines: [`${n} of ${of} hold their gas within ${LINE}%.`, u.held === 1 ? "Dark matter here is the cosmic share, not fitted." : ""] };
    };
    const m = mercury(u.pull);
    return [galaxies(), clusters(), { name: "MERCURY", state: m.state, word: m.state === "pass" ? "SURVIVES" : "BREAKS", lines: [m.line] }];
}
export function headline(cards) {
    const bad = cards.filter((c) => c.state === "fail").length, open = cards.filter((c) => c.state === "open").length;
    return bad ? `YOUR UNIVERSE BREAKS ON ${bad} OF 3` : open ? `NOTHING BREAKS YET, ${open} OF 3 UNDECIDED` : "YOUR UNIVERSE SURVIVES ALL 3";
}
const INK = { pass: "#8dffc8", fail: "#ff7a66", open: "#ffd278" };
export function openWhole(parent, u, gone) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:6px;padding:8px;overflow:auto";
    c.width = 960;
    c.height = 460;
    c.style.cssText = "width:min(960px,100%,120vh);border:1px solid #24405a;flex:none;cursor:pointer";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.35;text-align:center";
    let cards = judgeAll(u), paths = [], lap = orbit(0, 3), green = [], zoom = -1, frame = 0, began = performance.now();
    let child = null;
    const button = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "font:13px system-ui,sans-serif;padding:6px 10px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { act(); b.blur(); };
        bar.append(b);
        return b;
    };
    const held = button("", () => { u.held = (u.held + 1) % HELD.length; u.amount = 1; redo(); });
    const much = button("", () => { u.amount = (u.amount + 1) % AMOUNTS.length; redo(); });
    const pulls = button("", () => { u.pull = (u.pull + 1) % PULLS.length; redo(); });
    const back = button("BACK TO ALL THREE", () => { zoom = -1; label(); });
    const close = () => { cancelAnimationFrame(frame); root.remove(); gone(); };
    button("BACK (Esc)", close);
    const label = () => {
        held.textContent = `HELD BY: ${HELD[u.held]}`;
        much.textContent = u.held === 0 ? "NOTHING ADDED" : `${u.held === 1 ? "DARK MATTER" : "WEAK-PULL SETTING"}: ${AMOUNTS[u.amount][0]}`;
        much.disabled = u.held === 0;
        pulls.textContent = `PULL DIMENSIONS: ${PULLS[u.pull][0]}`;
        back.style.display = zoom < 0 ? "none" : "";
        text.innerHTML = (zoom >= 0 ? `<b>${CLUSTERS[zoom][0]}: misses by ${miss(zoom, u.held, AMOUNTS[u.amount][1]).toFixed(0)}%.</b> Gas let go at the measured speed; the dashed ring is where it should stay.`
            : cards.map((k) => `<div><b style="color:${INK[k.state]}">${k.name}: ${k.word}</b> ${k.lines.join(" ")}</div>`).join("") + "Click galaxies, a cluster or Mercury to step inside.") +
            `<div style="font-size:11px;opacity:0.7;margin-top:4px">A set survives if at least half is within ${LINE}%; if only measurement doubt gets it there, we cannot tell. Lines are our choices, made knowing earlier counts. Gravity strength, ripple speed and leak rules are not tested by these three. SPARC galaxies, 12 X-COP clusters (Eckert et al. 2019), Mercury's measured precession.</div>`;
    };
    const redo = () => {
        cards = judgeAll(u);
        const k = AMOUNTS[u.amount][1];
        green = scores(u.held, u.amount, 0).map((s) => s.rms <= LINE);
        paths = CLUSTERS.map((_, i) => gasPath(i, u.held, k));
        lap = orbit(PULLS[u.pull][1], 3);
        began = performance.now();
        label();
    };
    const draw = () => {
        frame = requestAnimationFrame(draw);
        if (child)
            return;
        const g = c.getContext("2d"), t = (performance.now() - began) / 1000, n = Math.floor(t / 4 * 2 * Math.PI / DT) % (STEPS + 1), on = judgeable(u.pull);
        const say = (s, x, y, ink, size = 13) => { g.fillStyle = ink; g.font = `${size}px system-ui,sans-serif`; g.textAlign = "center"; g.fillText(s, x, y); };
        const dot = (x, y, ink, s) => { g.fillStyle = ink; g.fillRect(x - s / 2, y - s / 2, s, s); };
        const gas = (i, x, y, size, dots) => {
            g.strokeStyle = "rgba(255,255,255,0.35)";
            g.setLineDash([4, 4]);
            g.beginPath();
            g.arc(x, y, size, 0, 7);
            g.stroke();
            g.setLineDash([]);
            const [px, py] = paths[i][n] ?? paths[i][paths[i].length - 1], ink = !on ? "#64788c" : miss(i, u.held, AMOUNTS[u.amount][1]) <= LINE ? INK.pass : INK.fail;
            for (let d = 0; d < dots; d++) {
                const a = d / dots * 2 * Math.PI;
                dot(x + (px * Math.cos(a) - py * Math.sin(a)) * size, y + (px * Math.sin(a) + py * Math.cos(a)) * size, ink, 3);
            }
        };
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, 960, 460);
        if (zoom >= 0) {
            gas(zoom, 480, 230, 120, 72);
            return;
        }
        say(headline(cards), 480, 30, cards.some((k) => k.state === "fail") ? INK.fail : cards.some((k) => k.state === "open") ? INK.open : INK.pass, 24);
        cards.forEach((k, i) => { const x = [175, 500, 805][i]; say(k.name, x, 64, "#e8f1ff", 15); say(k.word, x, 84, INK[k.state]); });
        const grey = cards[0].word === "NOT JUDGED";
        GALAXIES.forEach((_, i) => dot(32 + i % 14 * 22, 110 + Math.floor(i / 14) * 22 + 2 * Math.sin(t * 2 + i), grey ? "#33475c" : green[i] ? INK.pass : INK.fail, 11));
        CLUSTERS.forEach((_, i) => gas(i, 405 + i % 3 * 95, 135 + Math.floor(i / 3) * 90, 26, 16));
        g.save();
        g.beginPath();
        g.rect(655, 100, 300, 350);
        g.clip();
        const X = (p) => 805 + p * 75, Y = (p) => 260 - p * 75, pts = lap.pts;
        g.strokeStyle = INK[cards[2].state];
        g.beginPath();
        pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](X(x), Y(y)));
        g.stroke();
        const at = pts[Math.floor(t / 6 * pts.length / 3) % pts.length];
        dot(X(0), Y(0), "#ffd278", 14);
        dot(X(at[0]), Y(at[1]), "#e8f1ff", 8);
        g.restore();
    };
    c.onclick = (e) => {
        if (zoom >= 0)
            return;
        const b = c.getBoundingClientRect(), x = (e.clientX - b.left) * 960 / (b.width || 960), y = (e.clientY - b.top) * 460 / (b.height || 460);
        if (x < 345)
            child = openEvery(parent, u.held, u.amount, (h, a) => { child = null; u.held = h; u.amount = a; redo(); }, (h, a) => { u.held = h; u.amount = a; }, true);
        else if (x > 655)
            child = openMercury(parent, u.pull, () => { child = null; redo(); }, (p) => { u.pull = p; });
        else {
            const col = Math.round((x - 405) / 95), row = Math.round((y - 135) / 90);
            if (col >= 0 && col < 3 && row >= 0 && row < 4) {
                zoom = row * 3 + col;
                began = performance.now();
                label();
            }
        }
    };
    root.append(c, bar, text);
    parent.append(root);
    redo();
    draw();
    return () => { if (child)
        child();
    else if (zoom >= 0)
        back.click();
    else
        close(); };
}
