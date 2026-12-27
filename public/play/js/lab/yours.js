// YOUR UNIVERSE: one set of rules, judged by every real measurement we hold.
import { THEIR_LAWS } from "./wormhole.js";
import { LENSES, passes as lensPasses, sigmas, openWeigh } from "./weigh.js";
import { SPEEDS, passes as racePasses, verdict } from "./race.js";
import { DIMS, STARTS, SHARP, judge as leakJudge } from "./leak.js";
import { judge as starJudge, holds } from "./realstar.js";
export const OURS = { law: 0, speed: 4, dims: 0, start: 0 };
const mine = { ...OURS };
export function results(u) {
    const k = THEIR_LAWS[u.law][1], bad = LENSES.find((l) => !lensPasses(l, k)), d = SPEEDS[u.speed][1];
    const rule = { dims: DIMS[u.dims], start: STARTS[u.start], sharp: SHARP[0] };
    const leaks = [leakJudge(rule, 0), leakJudge(rule, 1)], ok = leaks.filter((l) => l.passes).length;
    const star = holds(starJudge(k, 1, true).miss);
    return [
        { name: "WEIGHED STARS", state: bad ? "fail" : "pass", line: bad ? `${bad.name}: its ring is ${sigmas(bad, k).toFixed(1)} error bars from yours.` : "Both measured rings are the size your gravity predicts." },
        { name: "GRAVITY RACE", state: racePasses(d) ? "pass" : "fail", line: verdict(d).replace(/^\w+: /, "") },
        { name: "GRAVITY LEAK", state: ok === 2 ? "pass" : ok ? "open" : "fail", line: `The ripple should seem ${leaks[0].sounds.toFixed(0)} million parsecs away; it sounded 44.${ok === 1 ? " The answer depends on which expansion rate is right." : ""}` },
        { name: "REAL STAR", state: star ? "open" : "fail", line: star ? "Your rule can fit this flare, but so can half and double gravity: it cannot decide." : "Your rule cannot make the flare that was seen." },
    ];
}
const COLOUR = { pass: "#8dffc8", fail: "#ff7a66", open: "#ffd278" };
const WORD = { pass: "SURVIVES", fail: "BREAKS", open: "CANNOT TELL" };
const AT = [[150, 110], [810, 110], [150, 320], [810, 320]];
export function openYours(parent, gone, enter) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;padding:10px;overflow:auto";
    c.width = 960;
    c.height = 430;
    c.style.cssText = "width:min(960px,100%,125vh);border:1px solid #24405a;flex:none;cursor:pointer";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.45;text-align:center";
    let now = results(mine), frame = 0;
    const shut = () => { cancelAnimationFrame(frame); root.remove(); };
    const close = () => { shut(); gone(); };
    const step = (i) => { shut(); enter(i, { ...mine }); };
    const button = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "font:13px system-ui,sans-serif;padding:7px 12px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { act(); b.blur(); };
        bar.append(b);
        return b;
    };
    const change = (key, size) => () => { mine[key] = (mine[key] + 1) % size; now = results(mine); label(); };
    const law = button("", change("law", THEIR_LAWS.length)), speed = button("", change("speed", SPEEDS.length));
    const dims = button("", change("dims", DIMS.length)), start = button("", change("start", STARTS.length));
    button("BACK TO OURS", () => { Object.assign(mine, OURS); now = results(mine); label(); });
    button("CLOSE (Esc)", close);
    const label = () => {
        law.textContent = `GRAVITY STRENGTH: ${THEIR_LAWS[mine.law][0]}`;
        speed.textContent = `RIPPLE SPEED: ${SPEEDS[mine.speed][0]}`;
        dims.textContent = `LEAK DIMENSIONS: ${DIMS[mine.dims]}`;
        start.textContent = `LEAK STARTS: ${STARTS[mine.start]} Mpc`;
        text.innerHTML = now.map((r) => `<div><b style="color:${COLOUR[r.state]}">${r.name}: ${WORD[r.state]}</b> ${r.line}</div>`).join("") +
            `<div style="font-size:11px;opacity:0.7;margin-top:6px">Click a world to step into its test. Leak dimensions count spacetime (ours is 4) and only fade ripples; they do not change gravity's pull as THEIR SPACE does. Surviving these four does not make a universe real. Sources are inside each test.</div>`;
    };
    c.onclick = (e) => {
        const box = c.getBoundingClientRect(), x = (e.clientX - box.left) * 960 / box.width, y = (e.clientY - box.top) * 430 / box.height;
        const i = AT.findIndex(([a, b]) => Math.hypot(x - a, y - b) < 70);
        if (i >= 0)
            step(i);
    };
    const paint = (time) => {
        if (!root.isConnected)
            return;
        const g = c.getContext("2d"), t = Math.max(0, time) / 1000, broken = now.filter((r) => r.state === "fail").length;
        const dot = (x, y, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
        const say = (s, x, y, colour, size) => { g.fillStyle = colour; g.font = `${size}px system-ui,sans-serif`; g.textAlign = "center"; g.fillText(s, x, y); };
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, 960, 430);
        for (let i = 0; i < 220; i++)
            dot((i * 367 + i * i * 29) % 960, (i * 211 + i * i * 17) % 430, 1, "#3d5266");
        AT.forEach(([x, y], i) => {
            const r = now[i], colour = COLOUR[r.state], fail = r.state === "fail";
            // each measurement sends its signal home; in a broken one it never arrives
            const reach = fail ? 0.5 : 1;
            g.strokeStyle = colour;
            g.lineWidth = 2;
            g.setLineDash(r.state === "open" ? [6, 8] : []);
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + (480 - x) * reach, y + (215 - y) * reach);
            g.stroke();
            g.setLineDash([]);
            for (let n = 0; n < 3; n++) {
                const p = ((t * 0.3 + n / 3) % 1) * reach;
                dot(x + (480 - x) * p, y + (215 - y) * p, 4, colour);
            }
            if (fail)
                for (let n = 0; n < 12; n++) {
                    const a = n * 0.52 + i, far = 8 + ((t * 40 + n * 13) % 34);
                    dot((x + 480) / 2 + far * Math.cos(a), (y + 215) / 2 + far * Math.sin(a), 2, colour);
                }
            g.globalAlpha = 0.18;
            dot(x, y, 56 + 4 * Math.sin(t * 2 + i), colour);
            g.globalAlpha = 1;
            dot(x, y, 34, "#0b1a2a");
            g.strokeStyle = colour;
            g.beginPath();
            g.arc(x, y, 34, 0, 2 * Math.PI);
            g.stroke();
            if (fail) {
                g.beginPath();
                g.moveTo(x - 24, y - 24);
                g.lineTo(x + 4, y - 3);
                g.lineTo(x - 8, y + 9);
                g.lineTo(x + 22, y + 26);
                g.stroke();
            }
            say(r.name, x, y + 78, "#e8f1ff", 15);
            say(WORD[r.state], x, y + 96, colour, 13);
        });
        dot(480, 215, 22, "#4f9dff");
        say("EARTH", 480, 258, "#e8f1ff", 13);
        say(broken ? `YOUR UNIVERSE BREAKS ON ${broken} OF 4` : "YOUR UNIVERSE SURVIVES", 480, 40, broken ? COLOUR.fail : COLOUR.pass, 24);
        frame = requestAnimationFrame(paint);
    };
    root.append(c, bar, text);
    parent.append(root);
    label();
    frame = requestAnimationFrame(paint);
    return close;
}
/** the weighed stars on their own screen, for stepping into from YOUR UNIVERSE */
export function openStars(parent, law, gone) {
    const root = document.createElement("div"), b = document.createElement("button"), view = openWeigh();
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;padding:10px;overflow:auto";
    view.el.style.cssText = "max-width:640px";
    view.draw(law, 3);
    const intro = view.el.firstElementChild;
    if (intro)
        intro.innerHTML = intro.innerHTML.replace("change GRAVITY above", "set in YOUR UNIVERSE");
    const close = () => { root.remove(); gone(); };
    b.textContent = "BACK (Esc)";
    b.onclick = close;
    root.append(view.el, b);
    parent.append(root);
    return close;
}
