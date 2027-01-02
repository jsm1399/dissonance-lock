/** The view from inside: you walk the field, the minds go on whether you watch or not. */
import { meetAnew } from "./contact.js";
import { forkEngine, turnEngine, paintEngine } from "./engine.js";
import { DEPTH, H, SPEEDS, W, YOU, agree, createWorld, expected, inDark, cross, ferry, pane, PANE, keep, live, otherLine, realityName, postsOf, stoneLeft, rewind, shout as call, speaker, step, tell, trustIn, FULL, WALL, blocked, build, crossing, energyOf, standing } from "./habitat.js";
import { NEARBY } from "./instrument.js";
import { HABITS, deed } from "./knower.js";
import { wake, EVERY } from "./caller.js";
import { aim, hold, front, R } from "./patch.js";
import { kindle, belief, words, LAMP } from "./rivals.js";
import { ROOM, RADIUS, inRoom, roomLaw } from "./mindroom.js";
import { begin, take, read, mire, REACH } from "./written.js";
import { found, tide, paint, draw_out, DW, DH } from "./deep.js";
import { wake as bear } from "./born.js";
import { sprout, grant } from "./experiment.js";
import { shelter, within, follows, next } from "./witness.js";
const KEY = "dissonance-lock-habitat";
const EYE = 30, NEAR = 4;
let closeOpen = null;
function load() {
    try {
        const w = JSON.parse(localStorage.getItem(KEY) ?? "null");
        if (w && Array.isArray(w.minds) && Array.isArray(w.pulses) && w.speed > 0)
            return w;
    }
    catch { /* start a new world */ }
    return createWorld(1 + (Date.now() % 100000));
}
export function openHabitat() {
    closeOpen?.();
    const canvas = document.createElement("canvas");
    canvas.id = "habitat";
    canvas.style.cssText = "position:fixed;inset:0;z-index:5";
    document.body.appendChild(canvas);
    const g = canvas.getContext("2d");
    let w = load(), sel = 0;
    w.caller ??= wake(w);
    let last = performance.now(), saved = last, raf = 0, sentAt = -9, toldAt = -9;
    const you = { x: W / 2, y: H - 90, yaw: -Math.PI / 2, w: 0 };
    let dragX = null, hit = -9;
    let tags = [];
    const held = new Set();
    let buttons = [];
    const save = () => { try {
        localStorage.setItem(KEY, JSON.stringify({ ...w, you: undefined }));
    }
    catch { /* not kept */ } };
    const law = (d) => {
        const i = SPEEDS.indexOf(w.speed);
        w.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + d))];
    };
    const shout = () => { if (w.t < sentAt || w.t - sentAt > 0.6) {
        sentAt = w.t;
        call(w, you.x, you.y, you.w);
    } };
    const claim = (v) => { if (w.t < toldAt || w.t - toldAt > 0.6) {
        toldAt = w.t;
        tell(w, you.x, you.y, v);
        w.pulses[w.pulses.length - 1].w = you.w;
    } };
    const beacons = () => { w.dark = !w.dark; };
    let carry = null;
    let said = "", saidTill = 0;
    let inDeep = false, returned = "";
    const probe = { x: DW / 2, y: DH / 2 };
    const fence = () => { said = you.w ? "No ground here to build on." : build(w, you.x, you.y, you.yaw); if (said.startsWith("wall"))
        deed(w, you.x, you.y); saidTill = performance.now() + 2500; };
    const onGround = () => w.pulses.flatMap((p) => { const off = Math.abs((p.w ?? 0) - you.w); return !off ? [p] : p.r > off ? [{ ...p, r: Math.sqrt(p.r * p.r - off * off) }] : []; });
    const nearest = (stonesOnly) => postsOf(w).findIndex((p) => !p.gone && p.held === undefined && (!stonesOnly || p.by !== undefined) && Math.hypot(p.x - you.x, p.y - you.y) < 55);
    const lift = () => { const i = nearest(false), n = i >= 0 && (postsOf(w)[i].w ?? 0) === you.w ? i : -1; if (carry !== null && !you.w)
        deed(w, you.x, you.y); carry = carry !== null || n < 0 ? null : n; };
    const push = () => { const n = nearest(false); if (n < 0)
        return; const p = postsOf(w)[n]; p.w = p.w ? 0 : DEPTH; };
    const smash = () => { const n = nearest(true); if (n < 0)
        return; postsOf(w)[n].gone = true; w.stone = stoneLeft(w) + 1; if (carry === n)
        carry = null; };
    const deepen = () => { you.w = you.w ? 0 : DEPTH; const p = carry === null ? undefined : postsOf(w)[carry]; if (p)
        p.w = you.w; };
    const past = [];
    let away = null;
    const say = (s, ms = 2500) => { said = s; saidTill = performance.now() + ms; };
    const shut = () => { say(shelter(w, you.x, you.y, you.yaw, (m, text) => { m.log.push({ t: w.t, text }); if (m.log.length > 9)
        m.log.shift(); }), 4000); };
    const undo = () => {
        grant(w);
        const back = rewind(w, past);
        if (!back)
            return;
        carry = null;
        w = back;
        if (w.witness?.from === w.t) {
            sel = w.witness.who;
            say(`The world went back. ${w.minds[sel].name} did not.`, 5000);
        }
    };
    const hop = () => { if (!w.other)
        return; if (carry === null)
        w = cross(w);
    else {
        w = ferry(w, carry, you.x + Math.cos(you.yaw) * 30, you.y + Math.sin(you.yaw) * 30);
        carry = postsOf(w).length - 1;
        deed(w, you.x, you.y);
    } past.length = 0; away = null; hit = -9; };
    const peek = () => {
        const x = Math.max(60, Math.min(W - 60, you.x + Math.cos(you.yaw) * 150)), y = Math.max(60, Math.min(H - 60, you.y + Math.sin(you.yaw) * 150));
        const r = you.w ? null : pane(w, x, y);
        said = r === "open" ? "A window opens. Minds that see it will come." : r === "shut" ? "The window closes." : r === "alone" ? "A window needs a second reality: rewind (Z) first." : r === "spent" ? `A window takes ${PANE} energy.` : "Return (T) before opening a window.";
        saidTill = performance.now() + 2500;
    };
    const showing = (o) => o.ahead && (o.ahead.got === undefined || w.t - o.ahead.end < 8) ? o.ahead : null;
    const fore = (o) => { const f = showing(o); return !f ? "" : f.got === undefined ? ` · foretells ${Math.max(0, f.n - w.t).toFixed(0)}s` : f.got ? " · CAME TRUE" : " · WAS WRONG"; };
    const hueOf = (who) => who === YOU ? "#ffffff" : w.minds[who].hue;
    const close = () => {
        save();
        cancelAnimationFrame(raf);
        canvas.remove();
        removeEventListener("keydown", down, true);
        removeEventListener("keyup", up, true);
        removeEventListener("pagehide", save);
        closeOpen = null;
    };
    const down = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey)
            return;
        e.stopImmediatePropagation();
        e.preventDefault();
        const k = e.key.toLowerCase();
        held.add(k);
        if (k === "escape")
            close();
        else if (e.repeat || (inDeep && k !== "m" && k !== "c"))
            return;
        else if (k === "q")
            law(-1);
        else if (k === "e")
            law(1);
        else if (k === " ")
            shout();
        else if (k === "b")
            beacons();
        else if (k === "z")
            undo();
        else if (k === "v")
            hop();
        else if (k === "o")
            peek();
        else if (k === "g")
            lift();
        else if (k === "x")
            smash();
        else if (k === "p")
            push();
        else if (k === "t")
            deepen();
        else if (k === "f")
            fence();
        else if (k === "h") {
            said = hold(w);
            saidTill = performance.now() + 2500;
        }
        else if (k === "k")
            shut();
        else if (k === "u") {
            const d = w.minds.map((m) => Math.hypot(m.x - you.x, m.y - you.y));
            begin(w, d.indexOf(Math.min(...d)));
        }
        else if (k === "c") {
            if (inDeep)
                say(draw_out(w, probe.x, probe.y));
            else
                say(take(w));
        }
        else if (k === "m") {
            inDeep = !inDeep;
            said = returned = "";
            if (inDeep) {
                w.deep ??= found(w, Date.now());
            }
        }
        else if (k >= "1" && k <= "3")
            sel = Number(k) - 1;
    };
    const up = (e) => { held.delete(e.key.toLowerCase()); };
    addEventListener("keydown", down, true);
    addEventListener("keyup", up, true);
    addEventListener("pagehide", save);
    canvas.addEventListener("pointerdown", (e) => {
        const b = buttons.find((q) => e.offsetX >= q.x && e.offsetX <= q.x + q.w && e.offsetY >= q.y && e.offsetY <= q.y + q.h);
        if (b) {
            b.run();
            return;
        }
        const t = tags.find((q) => Math.hypot(q.x - e.offsetX, q.y - e.offsetY) < 40);
        if (t)
            sel = t.i;
        dragX = e.clientX;
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
        if (dragX === null)
            return;
        you.yaw += (e.clientX - dragX) * 0.005;
        dragX = e.clientX;
    });
    canvas.addEventListener("pointerup", () => { dragX = null; });
    closeOpen = close;
    const text = (s, x, y, color = "#c9d4ee", size = 13) => {
        g.fillStyle = color;
        g.font = `${size}px ui-monospace, Menlo, Consolas, monospace`;
        g.fillText(s, x, y);
    };
    const ring = (x, y, r, color, dash = []) => {
        g.strokeStyle = color;
        g.setLineDash(dash);
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
    };
    const button = (label, x, y, width, run) => {
        g.strokeStyle = "#4a5a8a";
        g.strokeRect(x, y, width, 30);
        text(label, x + 10, y + 20);
        buttons.push({ x, y, w: width, h: 30, run });
    };
    function frame(now) {
        // a hidden tab draws no frames: that time is lived through too
        w.caller ??= wake(w);
        const missed = w.stamp ? live(w, (Date.now() - w.stamp) / 1000) : null;
        if (missed) {
            away = missed;
            past.length = 0;
        }
        w.stamp = Date.now();
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
        last = now;
        w.deep ??= found(w, Date.now());
        w.deep.mind ??= bear(w.deep);
        w.deep.contact ??= meetAnew();
        w.deep.engine ??= forkEngine(Date.now());
        const born = w.deep.born, died = w.deep.died, lived = tide(w, w.deep, Date.now());
        if (lived > 30)
            returned = `While you were away it lived ${Math.round(Math.min(lived, 900))}s: ${w.deep.born - born} born, ${w.deep.died - died} faded.`;
        if (inDeep) {
            const move = (a, b) => 220 * dt * (Number(held.has(b) || held.has("arrow" + (b === "d" ? "right" : "down"))) - Number(held.has(a) || held.has("arrow" + (a === "a" ? "left" : "up"))));
            probe.x = Math.max(0, Math.min(DW, probe.x + move("a", "d")));
            probe.y = Math.max(0, Math.min(DH, probe.y + move("w", "s")));
            step(w, dt);
            turnEngine(w.deep.engine, dt);
            w.you = { x: you.x, y: you.y, w: you.w }; // your body stays behind
            const ratio = devicePixelRatio || 1;
            if (canvas.width !== Math.round(innerWidth * ratio) || canvas.height !== Math.round(innerHeight * ratio)) {
                canvas.width = Math.round(innerWidth * ratio);
                canvas.height = Math.round(innerHeight * ratio);
            }
            g.setTransform(ratio, 0, 0, ratio, 0, 0);
            paint(g, w.deep, innerWidth, innerHeight, probe.x, probe.y, now < saidTill ? said : returned);
            paintEngine(g, w.deep.engine, innerWidth, innerHeight);
            if (now - saved > 3000) {
                saved = now;
                save();
            }
            if (closeOpen === close)
                raf = requestAnimationFrame(frame);
            return;
        }
        const axis = (a, b) => Number(held.has(b)) - Number(held.has(a));
        you.yaw += 1.8 * dt * (axis("a", "d") || axis("arrowleft", "arrowright"));
        const go = 110 * dt * (axis("s", "w") || axis("arrowdown", "arrowup"));
        const before = { x: you.x, y: you.y };
        you.x = Math.max(10, Math.min(W - 10, you.x + Math.cos(you.yaw) * go));
        you.y = Math.max(10, Math.min(H - 10, you.y + Math.sin(you.yaw) * go));
        if (!you.w && standing(w).some((q) => crossing(q, before.x, before.y, you.x, you.y) !== null)) {
            you.x = before.x;
            you.y = before.y;
        }
        const gap = (p, at) => Math.hypot(at.x - p.x, at.y - p.y) - p.r;
        const ahead = onGround().filter((p) => !p.yours && !p.talk && p.plea === undefined && gap(p, before) > 0);
        const held1 = carry === null ? undefined : postsOf(w)[carry];
        if (held1) {
            held1.x = Math.max(10, Math.min(W - 10, you.x + Math.cos(you.yaw) * 30));
            held1.y = Math.max(10, Math.min(H - 10, you.y + Math.sin(you.yaw) * 30));
        }
        w.curious = true;
        {
            const slow = mire(w, before.x, before.y);
            you.x = before.x + (you.x - before.x) * slow;
            you.y = before.y + (you.y - before.y) * slow;
        }
        w.you = { x: you.x, y: you.y, w: you.w };
        step(w, dt);
        keep(past, w);
        if (ahead.some((p) => gap(p, you) <= 0 && (you.w > 0 || !blocked(w, p, you.x, you.y))))
            hit = now;
        if (now - saved > 3000) {
            saved = now;
            save();
        }
        const ratio = devicePixelRatio || 1, cw = innerWidth, ch = innerHeight, side = 320;
        if (canvas.width !== Math.round(cw * ratio) || canvas.height !== Math.round(ch * ratio)) {
            canvas.width = Math.round(cw * ratio);
            canvas.height = Math.round(ch * ratio);
            canvas.style.width = `${cw}px`;
            canvas.style.height = `${ch}px`;
        }
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        const vw = cw - side, mid = vw / 2, horizon = ch * 0.42, focal = vw * 0.6;
        const m = w.minds[sel];
        const cos = Math.cos(you.yaw), sin = Math.sin(you.yaw);
        // camera space is [forward, right]
        const cam = (x, y) => [(x - you.x) * cos + (y - you.y) * sin, (y - you.y) * cos - (x - you.x) * sin];
        const at = (c, h) => [mid + (c[1] / c[0]) * focal, horizon + ((EYE - h) / c[0]) * focal];
        const line = (a, b) => {
            g.beginPath();
            g.moveTo(a[0], a[1]);
            g.lineTo(b[0], b[1]);
            g.stroke();
        };
        /** the part of a ground segment in front of the eye */
        const clip = (a, b) => {
            if (a[0] < NEAR && b[0] < NEAR)
                return null;
            const cut = (p, q) => p[0] >= NEAR ? p : [NEAR, p[1] + (q[1] - p[1]) * ((NEAR - p[0]) / (q[0] - p[0]))];
            return [cut(a, b), cut(b, a)];
        };
        /** a signal front, drawn as a wall of light standing on the ground */
        const wall = (x, y, r, height, color, alpha, dash = [], from) => {
            g.fillStyle = color;
            g.strokeStyle = color;
            g.lineWidth = 2;
            const reachAt = (a) => from ? front(w, from, Math.cos(a), Math.sin(a), r) : r;
            let prev = cam(x + reachAt(0), y);
            for (let i = 1; i <= 180; i++) {
                const a = (i / 180) * Math.PI * 2;
                const rho = reachAt(a), next = cam(x + rho * Math.cos(a), y + rho * Math.sin(a));
                const seg = clip(prev, next);
                prev = next;
                // where matter stopped it, the front has a hole
                if (!seg || (from && blocked(w, from, x + rho * Math.cos(a), y + rho * Math.sin(a))))
                    continue;
                const [p, q] = seg;
                const p0 = at(p, 0), p1 = at(p, height), q0 = at(q, 0), q1 = at(q, height);
                g.globalAlpha = alpha * 0.22;
                g.beginPath();
                g.moveTo(...p0);
                g.lineTo(...p1);
                g.lineTo(...q1);
                g.lineTo(...q0);
                g.fill();
                g.globalAlpha = alpha;
                g.setLineDash(dash);
                line(p1, q1);
                g.setLineDash([]);
                line(p0, q0);
            }
            g.globalAlpha = 1;
            g.lineWidth = 1;
        };
        g.save();
        g.beginPath();
        g.rect(0, 0, vw, ch);
        g.clip();
        g.fillStyle = w.side ? "#120718" : "#05060f";
        g.fillRect(0, 0, vw, horizon);
        if (you.w) {
            g.fillStyle = "#1b0a33";
            g.fillRect(0, 0, vw, ch);
        }
        g.fillStyle = "#0b0f26";
        g.fillRect(0, horizon, vw, ch - horizon);
        g.strokeStyle = "#232c58";
        for (let x = 0; x <= W; x += 50) {
            const s = clip(cam(x, 0), cam(x, H));
            if (s)
                line(at(s[0], 0), at(s[1], 0));
        }
        for (let y = 0; y <= H; y += 40) {
            const s = clip(cam(0, y), cam(W, y));
            if (s)
                line(at(s[0], 0), at(s[1], 0));
        }
        /** the ground each post cannot reach past a wall */
        const shadows = standing(w).flatMap((q) => postsOf(w).filter((p) => !p.gone && !p.w).map((p) => {
            const far = (x, y) => { const k = 420 / Math.max(1, Math.hypot(x - p.x, y - p.y)); return [x + (x - p.x) * k, y + (y - p.y) * k]; };
            return [[q.x1, q.y1], [q.x2, q.y2], far(q.x2, q.y2), far(q.x1, q.y1)];
        }));
        for (const s of shadows) {
            const c = s.map(([x, y]) => cam(x, y)), seen = [];
            c.forEach((a, i) => {
                const b = c[(i + 1) % c.length];
                if (a[0] >= NEAR)
                    seen.push(a);
                if ((a[0] >= NEAR) !== (b[0] >= NEAR))
                    seen.push([NEAR, a[1] + (b[1] - a[1]) * ((NEAR - a[0]) / (b[0] - a[0]))]);
            });
            if (seen.length < 3)
                continue;
            g.fillStyle = "rgba(0,0,0,0.3)";
            g.beginPath();
            seen.forEach((v, i) => { const [x, y] = at(v, 0); if (i)
                g.lineTo(x, y);
            else
                g.moveTo(x, y); });
            g.fill();
        }
        /** solid matter: a slab you cannot see signals or walk through */
        const slab = (q, faint) => {
            const seg = clip(cam(q.x1, q.y1), cam(q.x2, q.y2));
            if (!seg)
                return;
            const [a, b] = seg, a0 = at(a, 0), a1 = at(a, 22), b0 = at(b, 0), b1 = at(b, 22);
            g.beginPath();
            g.moveTo(...a0);
            g.lineTo(...a1);
            g.lineTo(...b1);
            g.lineTo(...b0);
            g.closePath();
            if (faint) {
                g.strokeStyle = "#c77dff";
                g.setLineDash([4, 4]);
                g.stroke();
                g.setLineDash([]);
                return;
            }
            g.fillStyle = "rgba(58,66,104,0.92)";
            g.fill();
            g.strokeStyle = "#aab6e8";
            g.stroke();
        };
        for (const p of onGround()) {
            const fade = Math.max(0.35, 1 - p.r / 1400);
            if (p.talk)
                continue;
            // a mind's call goes out low in its colour; the echo stands taller
            if (p.call !== undefined) {
                wall(p.x, p.y, p.r, p.sent === undefined ? 10 : 28, p.ghost ? "#ff4d6d" : w.minds[p.call].hue, fade, [], p);
                continue;
            }
            if (p.plea !== undefined) {
                wall(p.x, p.y, p.r, 44, "#ffd93d", fade, [], p);
                continue;
            }
            if (p.vision !== undefined) {
                wall(p.x, p.y, p.r, 34, "#ffd36b", fade, [2, 4], p);
                continue;
            }
            wall(p.x, p.y, p.r, 20, p.ghost ? "#ff4d6d" : p.leak ? "#3cf2d0" : p.yours ? "#ffffff" : "#8ea2ff", fade, [], p);
            // the ghost: where the chosen mind believes this signal is
            if (m.belief !== null && !p.ghost)
                wall(p.x, p.y, m.belief * (w.t - p.t0), 9, m.hue, fade * 0.9, [6, 8]);
        }
        // foretellings: a violet ghost of the post where a mind expects it, tied to that mind's colour
        for (const o of w.minds) {
            const f = showing(o);
            if (!f)
                continue;
            const c = f.got === undefined ? "#c77dff" : f.got ? "#7dff9b" : "#ff4d6d";
            wall(f.at[0], f.at[1], 14, 60, c, 0.9, [4, 4]);
            wall(f.at[0], f.at[1], 26, 6, o.hue, 0.8, [3, 5]);
        }
        // where a mind expects you next: a ring in its colour that it walks to and waits beside
        for (const o of w.minds)
            if (o.know?.guess)
                wall(o.know.guess.x, o.know.guess.y, 34, 12, o.hue, 1, [10, 4]);
        // ferried matter: an orange socket where a post was taken, a teal column where one arrived
        const c = w.caller, q = w.patch, hand = aim(w);
        if (hand && !you.w)
            wall(hand[0], hand[1], R, 4, "#b78bff", 0.55, [6, 8]);
        if (q)
            wall(q.x, q.y, q.r, 6, "#7a5cff", 0.9);
        if (q?.edge)
            wall(q.edge.x, q.edge.y, q.edge.r, 22, w.minds[q.who].hue, 1, [8, 5]);
        if (hand)
            text(q?.verdict ? `${q.verdict}  H: move it.` : q?.who !== undefined ? `${w.minds[q.who].name} was not told. It is timing the ground.` : q ? "Changed there. Watch the rings drag as they cross." : "H: the thing takes hold inside the violet ring (50 energy). Walk to move it.", 16, canvas.clientHeight - 207, q?.ok === false ? "#ff9aab" : "#cbb0ff", 14);
        if (c) {
            if (c.at && w.t > c.next - EVERY && w.t - (c.next - EVERY) < 2.5) {
                wall(c.at[0], c.at[1], 6, 150, "#ffffff", 0.9);
                wall(c.at[0], c.at[1], 22, 60, "#ff3df2", 0.7, [2, 6]);
            }
            if (c.test)
                [c.test.now, c.test.then].forEach((q, i) => {
                    const won = c.won === i, lost = c.won !== undefined && !won;
                    wall(q[0], q[1], won ? 30 : 12, won ? 110 : 45, lost ? "#666a80" : w.minds[i].hue, lost ? 0.4 : 0.95, won ? [] : [4, 3]);
                });
            if (c.line && w.t - c.over < 20)
                text(c.line, 16, canvas.clientHeight - 185, "#ffffff", 15);
        }
        for (const p of postsOf(w)) {
            if (p.left !== undefined && w.t - p.left < 60)
                wall(p.x, p.y, 14, 8, "#ff9f43", 0.8, [3, 4]);
            if (p.came !== undefined && !p.gone && w.t - p.came < 8) {
                wall(p.x, p.y, 14 + (w.t - p.came) * 6, 70, "#2ee6c9", 0.7 * (1 - (w.t - p.came) / 8), [4, 4]);
            }
        }
        // the other reality shows through: its signals, posts and minds, faint and dashed
        if (w.other) {
            const o = w.other;
            for (const p of o.pulses)
                if (!p.talk && !p.w)
                    wall(p.x, p.y, p.r, 14, "#c77dff", 0.2, [3, 7]);
            for (const p of postsOf(o))
                if (!p.gone && !p.w)
                    wall(p.x, p.y, 9, 34, "#c77dff", 0.4, [4, 4]);
            for (const n of o.minds)
                wall(n.x, n.y, 6, 26, n.hue, 0.45, [3, 4]);
        }
        for (const q of standing(w))
            slab(q, you.w > 0);
        for (const q of w.other ? standing(w.other) : [])
            slab(q, true);
        // words in flight: beads of light in the speaker's colour, each carrying its number and its age
        for (const p of onGround()) {
            const k = p.talk ?? p.tale ?? p.warn;
            if (!k || p.r < 12)
                continue;
            const hue = hueOf(k.who);
            g.fillStyle = hue;
            g.globalAlpha = Math.max(0.3, 1 - p.r / 1100);
            let near = null, best = Infinity;
            for (let i = 0; i < 120; i++) {
                const a = (i / 120) * Math.PI * 2;
                const c = cam(p.x + p.r * Math.cos(a), p.y + p.r * Math.sin(a));
                if (c[0] < NEAR * 3)
                    continue;
                const [x, y] = at(c, 14);
                if (x < 0 || x > vw)
                    continue;
                g.beginPath();
                g.arc(x, y, Math.max(1, Math.min(5, (2 * focal) / c[0])), 0, Math.PI * 2);
                g.fill();
                // the label sits where the ring crosses your line of sight, a little to one side per speaker
                const miss = Math.abs(x - (mid + (k.who - 1.5) * 130));
                if (miss < best) {
                    best = miss;
                    near = [x, y];
                }
            }
            // only words about to reach you, or just past, are spelled out
            if (near && Math.abs(Math.hypot(you.x - p.x, you.y - p.y) - p.r) < 90) {
                const words = p.warn ? `${speaker(w, k.who)}: ${p.ghost ? "a voice from ahead" : "calls back"}` : `${speaker(w, k.who)}: ${p.talk ? `${p.talk.v.toFixed(0)}, ${Math.max(0, w.t - p.talk.asOf).toFixed(0)}s old` : `${p.tale.deep.toFixed(0)} deep I saw ${p.tale.saw}`}`;
                const half = words.length * 3.6 + 4;
                g.globalAlpha = 0.85;
                g.fillStyle = "#05060f";
                g.fillRect(near[0] - half, near[1] - 21, half * 2, 17);
                g.globalAlpha = 1;
                g.textAlign = "center";
                text(words, near[0], near[1] - 8, hue, 12);
                g.textAlign = "left";
            }
            g.globalAlpha = 1;
        }
        for (const o of w.minds)
            if (o.vanished)
                wall(o.vanished.x, o.vanished.y, 14, 40, o.hue, 0.7, [3, 4]);
        for (const o of w.minds)
            if (o.haul)
                wall(o.haul.from[0], o.haul.from[1], 14, 40, o.hue, 0.8, [2, 3]);
        for (const o of w.minds)
            if (o.warned)
                wall(o.warned.at[0], o.warned.at[1], 14, 40, o.hue, 0.9, [8, 5]);
        tags = [];
        // while a remembered future is still open, the older hints stand aside
        const busy = !!w.witness?.claims.some((q) => q.end === undefined);
        // the window: a true opening onto the other reality's ground, with whoever stands by it there
        const win = w.pane, far = win && w.other && !you.w ? cam(win.x, win.y) : null;
        const glass = () => {
            if (!win || !far)
                return;
            const k = focal / far[0], [sx, sy] = at(far, 34), R = 34 * k;
            g.save();
            g.beginPath();
            g.arc(sx, sy, R, 0, Math.PI * 2);
            g.fillStyle = w.side ? "#05121f" : "#1f0a2a";
            g.fill();
            g.clip();
            g.strokeStyle = "#6b3fa0";
            for (let x = 0; x <= W; x += 50) {
                const s = clip(cam(x, 0), cam(x, H));
                if (s)
                    line(at(s[0], 0), at(s[1], 0));
            }
            for (const p of postsOf(w.other)) {
                const c = cam(p.x, p.y);
                if (p.gone || p.w || c[0] < far[0])
                    continue;
                const [bx, by] = at(c, 0), [, top] = at(c, 90), wide = (3 * focal) / c[0];
                g.fillStyle = "#e0b3ff";
                g.fillRect(bx - wide, top, wide * 2, by - top);
            }
            for (const [i, o] of w.other.minds.entries()) {
                if (o.trip || Math.hypot(o.x - win.x, o.y - win.y) > 80)
                    continue;
                const x = sx + Math.max(-0.6 * R, Math.min(0.6 * R, (cam(o.x, o.y)[1] - far[1]) * k)), [, foot] = at(far, 4), [, head] = at(far, 32);
                g.strokeStyle = o.hue;
                g.fillStyle = o.hue;
                g.lineWidth = Math.max(1, 3 * k);
                line([x, foot], [x, head]);
                g.beginPath();
                g.arc(x, head, Math.max(3, 6 * k), 0, Math.PI * 2);
                g.fill();
                g.lineWidth = 1;
                g.textAlign = "center";
                text(`other ${o.name} ${o.belief === null ? "?" : o.belief.toFixed(0)}`, x, head - 6 * k - 6 - i * 15, o.hue, 13);
                g.textAlign = "left";
            }
            g.restore();
            g.strokeStyle = "#d9a6ff";
            g.lineWidth = 3;
            g.beginPath();
            g.arc(sx, sy, R, 0, Math.PI * 2);
            g.stroke();
            g.lineWidth = 1;
        };
        // the minds' instrument: their ear, lines to the ears it used, and where it puts you (two marks: it cannot choose)
        const fix = w.mark && w.t - w.mark.made < 45 ? w.mark : null;
        const ray = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
        g.strokeStyle = "#ffd166";
        g.lineWidth = 2;
        for (const p of postsOf(w)) {
            const c = cam(p.x, p.y);
            if (p.ear && !p.gone && c[0] > NEAR * 3) {
                const [x, y] = at(c, 112);
                g.beginPath();
                g.arc(x, y, 14 * focal / c[0], 0, Math.PI * 2);
                g.stroke();
                ray(at(c, 0), [x, y]);
            }
        }
        for (const [i, spot] of (fix ? [fix, ...(fix.also ? [fix.also] : [])] : []).entries()) {
            const c = cam(spot.x, spot.y);
            if (c[0] <= NEAR * 3)
                continue;
            const [x, y] = at(c, 0), [tx, ty] = at(c, 70);
            g.setLineDash(fix.also ? [7, 7] : []);
            ray([x, y], [tx, ty]);
            if (!i)
                for (const e of fix.ears) {
                    const q = cam(...e);
                    if (q[0] > NEAR * 3) {
                        g.globalAlpha = 0.45;
                        ray(at(q, 0), [x, y]);
                        g.globalAlpha = 1;
                    }
                }
            g.textAlign = "center";
            text(fix.also ? "you, perhaps?" : `they place you here${spot.deep ? `, ${spot.deep} deep` : ""}`, tx, ty - 8, "#ffd166", 14);
            g.textAlign = "left";
            g.setLineDash([]);
        }
        // the appointment: a ring on the ground where a call you have not made will set out
        const meet = w.meet && (!w.meet.end || w.t - w.meet.ended < 8) ? w.meet : null;
        const left = meet ? Math.max(0, meet.due - w.t) : 0;
        for (const s of meet ? [meet, ...(meet.also ? [meet.also] : [])] : []) {
            const tone = meet.end === "kept" ? "#8ee6a8" : meet.end === "broken" ? "#6b7399" : "#ff4d6d";
            g.strokeStyle = tone;
            g.lineWidth = 3;
            const rim = Array.from({ length: 25 }, (_, i) => cam(s.x + NEARBY * Math.cos(i * Math.PI / 12), s.y + NEARBY * Math.sin(i * Math.PI / 12)));
            for (let i = 0; i < 24; i++)
                if (rim[i][0] > NEAR * 3 && rim[i + 1][0] > NEAR * 3)
                    ray(at(rim[i], 0), at(rim[i + 1], 0));
            const c = cam(s.x, s.y);
            if (c[0] <= NEAR * 3)
                continue;
            const [x, y] = at(c, 0), [tx, ty] = at(c, 140);
            ray([x, y], [tx, ty]);
            g.textAlign = "center";
            text(meet.end ? meet.end : `you call from here in ${left.toFixed(0)}s${s.deep ? `, ${s.deep} deep` : ""}`, tx, ty - 8, tone, 15);
            g.textAlign = "left";
        }
        g.lineWidth = 1;
        // the shelter: a gold dome of held time
        const dome = w.haven;
        if (dome) {
            g.strokeStyle = "#ffd36b";
            g.lineWidth = 1.5;
            const arc = (point, n) => {
                let prev = null;
                for (let i = 0; i <= n; i++) {
                    const [x, y, h] = point(i / n), c = cam(x, y);
                    if (prev && c[0] > NEAR * 3 && prev.c[0] > NEAR * 3)
                        line(at(prev.c, prev.h), at(c, h));
                    prev = { c, h };
                }
            };
            for (let s = 0; s < 8; s++) {
                const a = (s / 8) * Math.PI * 2 + w.t * 0.2;
                g.globalAlpha = 0.6;
                arc((f) => { const t = f * Math.PI / 2; return [dome.x + dome.r * Math.cos(t) * Math.cos(a), dome.y + dome.r * Math.cos(t) * Math.sin(a), 56 * Math.sin(t)]; }, 10);
            }
            for (const t of [0, 0.5, 1]) {
                g.globalAlpha = t ? 0.6 : 1;
                arc((f) => [dome.x + dome.r * Math.cos(t) * Math.cos(f * Math.PI * 2), dome.y + dome.r * Math.cos(t) * Math.sin(f * Math.PI * 2), 56 * Math.sin(t)], 40);
            }
            g.globalAlpha = 1;
            g.lineWidth = 1;
        }
        sprout(w);
        {
            const b = w.bloom, on = w.t - b.litAt < 2;
            wall(b.x, b.y, on ? 70 : 18, on ? 16 : 7, on ? "#ffffff" : "#3fd6e0", on ? 1 : 0.7, []);
        }
        kindle(w);
        if (w.room) {
            const q = w.room, here = inRoom(w), c = cam(ROOM[0], ROOM[1]);
            wall(ROOM[0], ROOM[1], RADIUS, here ? 70 : 45, "#b48cff", here ? 0.9 : 0.45, here ? [] : [6, 6]);
            wall(ROOM[0], ROOM[1], q.lit ? 30 : 10, q.lit ? 40 : 8, q.lit ? "#fff3a0" : "#7a4ab0", here || q.lit ? 1 : 0.6, []);
            wall(q.stone[0], q.stone[1], 9, 12, q.mute === "weight" || q.mute === "all" ? "#6a6480" : "#e8e2d0", 1, []);
            if (c[0] >= NEAR) {
                const p = at(c, 85);
                g.globalAlpha = 1;
                g.textAlign = "center";
                text(`${w.minds[q.who].name}'s room: ${roomLaw(q)}${q.done >= 0 ? " (tested)" : q.from >= 0 ? ` \u00b7 testing ${Math.max(0, 16 - (w.t - q.from)).toFixed(0)}s` : ""}`, p[0], p[1], "#c9a8ff", 14);
                g.textAlign = "left";
            }
        }
        if (!w.scribe && w.t > 8)
            begin(w);
        if (w.scribe && w.scribe.stage !== "gone") {
            const q = w.scribe, s = q.site, on = s.lit > w.t, held = q.stage === "held", c = cam(s.x, s.y);
            if (!held) {
                wall(s.x, s.y, REACH, s.slow > w.t ? 30 : 12, s.slow > w.t ? "#6ab0ff" : "#5dffb0", 0.6, [3, 5]);
                for (const t0 of s.rings)
                    wall(s.x, s.y, Math.max(2, (w.t - t0) * 90), 3, "#8ff7ff", 0.9, []);
                wall(s.stone[0], s.stone[1], 7, 14, "#5dffb0", 1, []);
                wall(s.x, s.y, on ? 24 : 5, on ? 60 : 34, on ? "#ffffff" : "#5dffb0", on ? 1 : 0.8, []);
                if (c[0] >= NEAR) {
                    const p = at(c, 78);
                    g.globalAlpha = 1;
                    g.textAlign = "center";
                    const a = w.minds[q.who].name, z = w.minds[q.critic].name;
                    text(q.stage === "try" ? `${a} tries a law it wrote` : q.stage === "amend" ? `${z} changed one part. Trying it` : q.stage === "carry" ? `${a} carries its law to the lamp \u00b7 C takes it` : "a written law \u00b7 C picks it up", p[0], p[1] - 17, "#dfffee", 14);
                    s.law.forEach((l, k) => text(read(l), p[0], p[1] + k * 17, s.due[k] ? "#ffffff" : "#5dffb0", 13));
                    g.textAlign = "left";
                }
            }
            if (held || c[0] < NEAR) {
                g.textAlign = "center";
                text(held ? "You carry the law. C sets it down." : "A written law is running behind you.", cw / 2, ch - 100, "#5dffb0", 15);
                g.textAlign = "left";
            }
        }
        {
            const d = w.duel;
            wall(LAMP[0], LAMP[1], d.lit ? 45 : 14, d.lit ? 40 : 8, d.lit ? "#fff3a0" : "#b06a2a", d.lit ? 1 : 0.8, []);
            wall(d.rock[0], d.rock[1], 9, 12, "#e8e2d0", 1, []);
            if (d.stage !== "watch")
                for (const r of [0, 1]) {
                    const m = w.minds[r + 1], c = cam(m.x, m.y);
                    if (c[0] < NEAR)
                        continue;
                    const p = at(c, 0);
                    g.globalAlpha = 1;
                    g.textAlign = "center";
                    text(`${m.name}: ${words(belief(d, r))}${d.stage === "ask" ? " \u2014 give me the time" : ""}`, p[0], p[1] + 20 + r * 16, m.hue, 14);
                    g.textAlign = "left";
                }
        }
        // what the witness remembers stands in the world: a gold outline where it will happen, and how soon
        const vis = w.witness;
        for (const [n, q] of (vis?.claims ?? []).entries()) {
            if (q.end !== undefined && w.t - q.end > 6)
                continue;
            const tone = q.ok === undefined ? (q.k === "voice" ? "#ff9bf0" : "#ffd36b") : q.ok ? "#7dff9b" : "#ff4d6d";
            wall(q.x, q.y, 24, 3, tone, 0.9, [3, 4]);
            const c = cam(q.x, q.y);
            if (c[0] <= NEAR * 3)
                continue;
            const k1 = focal / c[0], [x, foot] = at(c, 0), [, head] = at(c, 32);
            g.strokeStyle = tone;
            g.lineWidth = 2;
            g.setLineDash([5, 4]);
            line([x - 5 * k1, foot], [x, head + 10 * k1]);
            line([x + 5 * k1, foot], [x, head + 10 * k1]);
            line([x, head + 10 * k1], [x, head]);
            g.beginPath();
            g.arc(x, head, Math.max(3, 6 * k1), 0, Math.PI * 2);
            g.stroke();
            g.setLineDash([]);
            g.lineWidth = 1;
            const what = q.k === "call" ? "you call from here" : q.k === "deed" ? "you act here" : "the thing speaks here";
            g.textAlign = "center";
            text(q.ok === undefined ? `${what} in ${Math.max(0, q.t - w.t).toFixed(0)}s` : q.ok ? `${what}: IT CAME TRUE` : `${what}: IT DID NOT`, x, Math.max(112 + n * 18, head - 6 * k1 - 12 - n * 18), tone, 15);
            g.textAlign = "left";
        }
        const things = [
            ...(far ? [{ c: [far[0] + 60, far[1]], i: -2, by: undefined, dim: false }] : []),
            ...postsOf(w).filter((p) => !p.gone).map((p) => ({ c: cam(p.x, p.y), i: -1, by: p.by, dim: (p.w ?? 0) !== you.w })),
            ...w.minds.map((o, i) => ({ c: cam(o.x, o.y), i, by: undefined, dim: Math.abs((o.w ?? 0) - you.w) > 90 })),
        ].filter((t) => t.c[0] > NEAR * 3).sort((a, b) => b.c[0] - a.c[0]);
        for (const t of things) {
            const k = focal / t.c[0];
            if (t.i === -2) {
                glass();
                continue;
            }
            if (t.i < 0) {
                const [bx, by] = at(t.c, 0), [, top] = at(t.c, t.by === undefined ? 90 : 45);
                g.fillStyle = t.by === undefined ? "#8a9cf0" : w.minds[t.by].hue;
                g.globalAlpha = t.dim ? 0.18 : Math.max(0.3, Math.min(1, (t.c[0] / 110) ** 2));
                g.fillRect(bx - 3 * k, top, 6 * k, by - top);
                g.globalAlpha = 1;
                continue;
            }
            const o = w.minds[t.i], shocked = w.t - o.shock < 1.5;
            const [x, foot] = at(t.c, 0), [, head] = at(t.c, shocked ? 40 : 32);
            g.strokeStyle = o.hue;
            g.fillStyle = o.hue;
            g.lineWidth = Math.max(1, 3 * k);
            line([x, foot], [x, head]);
            g.beginPath();
            g.arc(x, head, Math.max(3, 6 * k), 0, Math.PI * 2);
            g.fill();
            g.lineWidth = 1;
            const label = head - 6 * k - 30;
            g.textAlign = "center";
            text(`${o.name} ${o.belief === null ? "?" : o.belief.toFixed(0)}${o.asked !== undefined ? " · SIGN?" : o.knows ? " · knows someone" : ""}${fore(o)}`, x, label - (showing(o) ? t.i * 34 : 0), o.hue, 15);
            if (o.hush)
                text("one post is silent", x, label + 16, "#ffc46b", 12);
            else if (o.ear && w.t - o.ear.t < 2)
                text(`hears ${speaker(w, o.ear.who)}: ${o.ear.v.toFixed(0)}`, x, label + 16, hueOf(o.ear.who), 12);
            else if (o.probe)
                text("listening for its echo", x, label + 16, o.hue, 12);
            else if (o.teller != null)
                text(o.teller === YOU ? "on your word" : `on ${speaker(w, o.teller)}'s word`, x, label + 16, hueOf(o.teller), 12);
            if (w.t - (o.torn ?? -99) < 2.5)
                text("effect before cause", x, label - 36, "#ff4d6d", 14);
            if (shocked)
                text(`! ${(o.surprise ?? 0).toFixed(0)}\u00d7 off`, x, label - 18, "#ff6b81", 16);
            const k0 = o.know, g0 = k0?.guess;
            if (k0?.was && w.t - k0.was.t < 6)
                text(k0.was.ok ? "I KNEW IT" : "SURPRISED", x, label - 54, k0.was.ok ? "#7dff9b" : "#ff6b81", 18);
            if (g0)
                text(`expects you: you ${HABITS[g0.habit]} (${k0.hit ?? 0} right, ${k0.miss ?? 0} wrong)`, x, label + 32, o.hue, 12);
            if (vis?.who === t.i) {
                g.strokeStyle = "#ffd36b";
                g.lineWidth = 2;
                g.beginPath();
                g.ellipse(x, head - 6 * k - 3, Math.max(6, 11 * k), Math.max(2, 4 * k), 0, 0, Math.PI * 2);
                g.stroke();
                g.lineWidth = 1;
                text("remembers what has not happened", x, label - 72, "#ffd36b", 14);
            }
            else if (vis?.heard.includes(t.i) && next(vis, t.i))
                text(follows(vis, t.i) ? `follows ${w.minds[vis.who].name}` : "has heard it. Waiting to see", x, label - 72, "#ffd36b", 12);
            if (!w.haven && !busy && !you.w && within(w, you.x, you.y, you.yaw) === t.i)
                text("K  shelter", x, head + 6 * k + 18, "#ffd36b", 13);
            g.textAlign = "left";
            tags.push({ x, y: head, i: t.i });
        }
        for (const [i, o] of w.minds.entries()) {
            const t = o.twin, c = cam(o.x, o.y);
            if (!t?.met || w.t - t.done > 20 || c[0] <= NEAR * 3)
                continue;
            const [x, y] = at(c, 32);
            g.textAlign = "center";
            text(t.differs ? "MET ITSELF: they differ" : "MET ITSELF", x, y - (6 * focal) / c[0] - 52 - i * 18, "#ffffff", 16);
            g.textAlign = "left";
        }
        const flash = 1 - (now - hit) / 350;
        if (flash > 0) {
            g.strokeStyle = `rgba(160,180,255,${flash})`;
            g.lineWidth = 14;
            g.strokeRect(0, 0, vw, ch);
            g.lineWidth = 1;
        }
        // a small chart of the field: you are white
        const k = 0.2, ox = 16, oy = ch - H * k - 16;
        g.fillStyle = "rgba(5,6,15,0.85)";
        g.fillRect(ox, oy, W * k, H * k);
        g.save();
        g.beginPath();
        g.rect(ox, oy, W * k, H * k);
        g.clip();
        for (const p of onGround()) {
            const [color, dash] = [p.ghost ? "#ff4d6d" : p.plea !== undefined ? "#ffd93d" : p.talk ? hueOf(p.talk.who) : p.call !== undefined ? w.minds[p.call].hue : "#46569c", p.talk ? [2, 5] : []];
            g.strokeStyle = p.vision !== undefined ? "#ffd36b" : color;
            g.setLineDash(dash);
            g.beginPath();
            for (let n = 0; n <= 90; n++) {
                const a = (n / 90) * Math.PI * 2, rho = front(w, p, Math.cos(a), Math.sin(a), p.r);
                g.lineTo(ox + (p.x + rho * Math.cos(a)) * k, oy + (p.y + rho * Math.sin(a)) * k);
            }
            g.stroke();
            g.setLineDash([]);
        }
        for (const s of shadows) {
            g.fillStyle = "rgba(120,130,190,0.14)";
            g.beginPath();
            s.forEach(([x, y], i) => { if (i)
                g.lineTo(ox + x * k, oy + y * k);
            else
                g.moveTo(ox + x * k, oy + y * k); });
            g.fill();
        }
        if (w.caller) {
            const { at, test, won } = w.caller;
            if (at) {
                g.strokeStyle = "#ff3df2";
                g.beginPath();
                g.arc(ox + at[0] * k, oy + at[1] * k, 6, 0, 7);
                g.stroke();
            }
            if (test)
                [test.now, test.then].forEach((q, i) => { g.strokeStyle = won === undefined || won === i ? w.minds[i].hue : "#666a80"; const x = ox + q[0] * k, y = oy + q[1] * k; line([x - 5, y - 5], [x + 5, y + 5]); line([x - 5, y + 5], [x + 5, y - 5]); });
        }
        if (w.patch) {
            const q = w.patch;
            ring(ox + q.x * k, oy + q.y * k, q.r * k, "#7a5cff");
            if (q.edge)
                ring(ox + q.edge.x * k, oy + q.edge.y * k, q.edge.r * k, w.minds[q.who].hue, [4, 3]);
            for (const r of q.rays) {
                g.fillStyle = r.late >= 40 ? "#ff4d6d" : "#8a93b8";
                g.fillRect(ox + r.x * k - 1.5, oy + r.y * k - 1.5, 3, 3);
            }
        }
        if (hand)
            ring(ox + hand[0] * k, oy + hand[1] * k, R * k, "#b78bff", [3, 3]);
        for (const q of standing(w)) {
            g.strokeStyle = "#ffffff";
            g.lineWidth = 3;
            line([ox + q.x1 * k, oy + q.y1 * k], [ox + q.x2 * k, oy + q.y2 * k]);
            g.lineWidth = 1;
        }
        for (const p of postsOf(w)) {
            if (p.gone)
                continue;
            g.strokeStyle = p.came !== undefined ? "#2ee6c9" : p.by === undefined ? "#8a9cf0" : w.minds[p.by].hue;
            g.setLineDash(p.w ? [2, 2] : []);
            g.strokeRect(ox + p.x * k - 4, oy + p.y * k - 4, 8, 8);
            g.setLineDash([]);
            if (p.w)
                text("unseen", ox + p.x * k + 7, oy + p.y * k + 3, "#ffd166", 10);
        }
        for (const o of w.minds) {
            const f = showing(o);
            if (!f)
                continue;
            g.strokeStyle = "#c77dff";
            g.setLineDash([3, 3]);
            g.beginPath();
            g.moveTo(ox + o.x * k, oy + o.y * k);
            g.lineTo(ox + f.at[0] * k, oy + f.at[1] * k);
            g.stroke();
            g.strokeRect(ox + f.at[0] * k - 6, oy + f.at[1] * k - 6, 12, 12);
            g.setLineDash([]);
        }
        if (w.pane)
            ring(ox + w.pane.x * k, oy + w.pane.y * k, 7, "#d9a6ff", []);
        if (w.haven)
            ring(ox + w.haven.x * k, oy + w.haven.y * k, w.haven.r * k, "#ffd36b");
        for (const q of w.witness?.claims ?? [])
            if (q.end === undefined)
                ring(ox + q.x * k, oy + q.y * k, 5, q.k === "voice" ? "#ff9bf0" : "#ffd36b", [2, 2]);
        for (const o of w.minds) {
            g.fillStyle = o.hue;
            g.fillRect(ox + o.x * k - 3, oy + o.y * k - 3, 6, 6);
        }
        for (const o of w.other?.minds ?? []) {
            g.strokeStyle = o.hue;
            g.setLineDash([2, 2]);
            g.strokeRect(ox + o.x * k - 4, oy + o.y * k - 4, 8, 8);
            g.setLineDash([]);
        }
        g.strokeStyle = "#ffffff";
        line([ox + you.x * k, oy + you.y * k], [ox + you.x * k + cos * 14, oy + you.y * k + sin * 14]);
        g.fillStyle = "#ffffff";
        g.fillRect(ox + you.x * k - 3, oy + you.y * k - 3, 6, 6);
        g.restore();
        g.restore();
        // one line at the foot of the view says where the shelter and its witness stand
        const v = w.witness, who = v ? w.minds[v.who].name : "";
        // what it said about you is settled in large letters: the spot is often underfoot
        const settled = v?.claims.find((q) => q.k !== "voice" && q.ok !== undefined && w.t - q.end < 5);
        if (settled) {
            g.textAlign = "center";
            text(settled.ok ? `It came true, as ${who} said.` : `${who} was wrong. It did not happen.`, mid, ch * 0.72, settled.ok ? "#7dff9b" : "#ff6b81", 24);
            g.textAlign = "left";
        }
        const done = v?.claims.filter((q) => q.end !== undefined) ?? [];
        const inside = w.haven ? w.minds[w.haven.who] : null;
        const has = !!inside?.lived?.some((e) => e.k !== "voice" && w.t - e.t < 9);
        const foot = inside ? (has ? `${inside.name} has felt it. Z now: the world goes back, ${inside.name} does not.` : `${inside.name} is sheltered. Press Space and let the ring reach it. K lets go.`)
            : !v || !v.claims.length ? "K: shelter a mind from a rewind, so it remembers what the world forgets."
                : done.length < v.claims.length ? `${who} remembers. Do it again and it comes true; do otherwise and it fails.`
                    : `${who}: ${done.filter((q) => q.ok).length} came true, ${done.filter((q) => q.ok === false).length} did not.`;
        g.textAlign = "center";
        const bl = w.bloom;
        (w.duel?.say.match(/[^.]+\.( |$)/g) ?? []).reduce((a, s) => { const l = a[a.length - 1]; if (l !== undefined && l.length + s.length < 78)
            a[a.length - 1] = l + s;
        else
            a.push(s); return a; }, []).forEach((s, k, a) => text(s.trim(), mid, ch - 172 - (a.length - 1 - k) * 18, "#fff3a0", 14));
        if (bl?.say)
            text(bl.say, mid, ch - 44, "#8ff7ff", 20);
        text(foot, Math.max(mid, 196 + foot.length * 3.9), ch - 18, inside || v ? "#ffd36b" : "#c9b37a", 14);
        g.textAlign = "left";
        g.fillStyle = "#080a1a";
        g.fillRect(vw, 0, side, ch);
        buttons = [];
        text("The Inhabitants", 16, 34, "#eef2ff", 22);
        text("W S walk   A D or drag turn   space: send a signal they can time   M: the deep", 16, 56, "#7f8bb5");
        const held3 = w.minds.map((o) => o.belief);
        if (held3.every((b) => b !== null)) {
            const split = held3.some((b) => !agree(b, held3[0])), wrong = held3.every((b) => !agree(b, w.speed));
            const line3 = w.minds.map((o) => `${o.name} ${o.belief.toFixed(0)}`).join(",  ");
            text(split ? `They disagree:  ${line3}` : wrong ? `They agree, and all are wrong:  ${line3}` : "They agree, and they are right.", 16, 80, split || wrong ? "#ff9aab" : "#8ee6a8", 14);
        }
        if (w.dark)
            text("Beacons off: they learn only by calling and timing the echo. Try Q or E.", 16, 100, "#ffc46b", 14);
        if (w.pulses.some((p) => p.ghost))
            text("You rewrote the past. Red signals come from the future you left behind.", 16, 122, "#ff4d6d", 14);
        text(you.w ? "Out of their sight. Walls do not stop you here. Space: call. T: return." : "T: step into the fourth direction. Near a mind, then Space: it may follow.", 16, ch - H * 0.2 - 28, you.w ? "#d9a6ff" : "#7f8bb5", 14);
        text(carry !== null ? `You carry a post. G sets it down${w.other ? ", V takes it into the other reality" : ""}.` : `G lift a post   P push it out of sight   X break a raised stone   stone left: ${stoneLeft(w)}`, 16, 144, carry !== null ? "#ffffff" : "#7f8bb5");
        if (!busy && !w.haven)
            text("They watch what you do (F, G, Space). After three deeds, a mind guesses your next.", 16, 244, "#7f8bb5");
        let ask = "Space, then Z: your undone call reaches them before you make it, and they go to meet you.";
        if (meet?.end)
            ask = meet.end === "kept" ? "You kept it. The minds trust what they hear from ahead." : "Broken. That call stays in the other reality, and those who waited will not go again.";
        else if (meet) {
            const c = cam(meet.x, meet.y), side = c[0] < 0 ? "back" : Math.abs(c[1]) < c[0] * 0.4 ? "forward" : c[1] > 0 ? "right" : "left";
            const paces = Math.min(...[meet, ...(meet.also ? [meet.also] : [])].map((q) => Math.hypot(q.x - you.x, q.y - you.y)));
            ask = `Appointment in ${left.toFixed(0)}s. ${paces <= NEARBY ? "You are in the ring" : `Walk ${side} into the ring`}. Space at 0 keeps it; silence breaks it.`;
        }
        const q0 = w.witness?.claims.find((q) => q.end === undefined && q.k !== "voice") ?? w.witness?.claims.find((q) => q.end === undefined);
        if (!busy && !w.haven)
            text(ask, 16, 266, meet ? "#ff8fa3" : "#ffd166", 14);
        else if (q0) {
            const c = cam(q0.x, q0.y), turn = c[0] < 0 ? "behind you" : Math.abs(c[1]) < c[0] * 0.4 ? "ahead" : c[1] > 0 ? "to your right" : "to your left";
            const d = Math.hypot(q0.x - you.x, q0.y - you.y), s = Math.max(0, q0.t - w.t).toFixed(0), name = w.minds[w.witness.who].name;
            const where = d <= 50 ? "where you stand" : `${turn}, ${d.toFixed(0)} paces`;
            text(q0.k === "voice" ? `${name} remembers: the thing speaks ${turn} in ${s}s.` : `${name} remembers: in ${s}s you ${q0.k === "call" ? "call from" : "act"} ${where}.`, 16, 258, "#ffd36b", 16);
            text(q0.k === "voice" ? "Where you stand helps decide where it speaks." : q0.k === "call" ? "Space then, and it comes true. Or do something else." : "Do it then (F or G), or do something else.", 16, 276, "#c9b37a", 13);
        }
        if (fix)
            text(`Their instrument (${fix.ears.length} ears): ${fix.also ? "two places fit" : `one place fits, ${fix.deep} deep, ${Math.hypot(fix.x - you.x, fix.y - you.y).toFixed(0)} paces from where you stand`}.`, 16, 286, "#ffd166", 14);
        if (w.other) {
            text(`You are in reality ${realityName(w.side)}. Dashed shapes are the other one.`, 16, 166, "#d9a6ff", 13);
            text(otherLine(w.other), 16, 184, "#d9a6ff", 13);
            const found = [...w.minds, ...w.other.minds].filter((m) => m.beyond).length;
            const deep = [w, w.other].some((r) => postsOf(r).slice(0, 3).some((p) => p.w && !p.gone));
            text(found ? `Minds that know of another world: ${found}` : deep ? "A deep post is heard in both realities. Give minds a minute." : "Cross, move a lit post (G), push it deep (P), cross back.", 156, 212, "#3cf2d0", 13);
            button("V  cross over", 16, 194, 130, hop);
        }
        else
            text("Move a post (G), wait 6s, rewind (Z): a mind acts on the future you undo.", 16, 166, "#7f8bb5");
        const ly = w.other ? 312 : 190;
        text(`F raise or take down a wall (${WALL})   energy ${energyOf(w).toFixed(0)}`, 16, ly, "#eef2ff");
        g.fillStyle = "#1a2250";
        g.fillRect(16, ly + 8, FULL * 2, 6);
        g.fillStyle = energyOf(w) < WALL ? "#ff6b81" : "#8ee6a8";
        g.fillRect(16, ly + 8, energyOf(w) * 2, 6);
        if (w.other)
            text(w.pane ? "A window is open: O closes it." : `O  open a window to the other reality (${PANE})`, 16, ly + 56, "#d9a6ff", 14);
        if (now < saidTill)
            text(said, 16, ly + 34, "#ffc46b", 14);
        const px = cw - side + 16;
        text("The law of this world", px, 30, "#7f8bb5");
        text(`Signals travel ${w.speed}`, px, 55, "#eef2ff", 19);
        button("Q  slower", px, 66, 140, () => law(-1));
        button("E  faster", px + 148, 66, 140, () => law(1));
        button(w.dark ? "B  light the beacons" : "B  put out the beacons", px, 102, 196, beacons);
        button("Z  rewind", px + 204, 102, 84, undo);
        text("Tell them signals travel (true or not)", px, 154, "#7f8bb5", 12);
        SPEEDS.forEach((v, i) => button(String(v), px + i * 58, 162, 56, () => claim(v)));
        w.minds.forEach((o, i) => {
            if (i === sel) {
                g.fillStyle = "#1a2250";
                g.fillRect(px + i * 98, 204, 92, 30);
            }
            button(`${o.name} ${o.belief === null ? "?" : o.belief.toFixed(0)}`, px + i * 98, 204, 92, () => { sel = i; });
        });
        text(`${m.name} ${m.twin && (m.twin.done === undefined ? m.twin.pane === w.pane?.id : w.t - m.twin.done < 30) ? (m.twin.done === undefined ? "looks through the window" : !m.twin.met ? "saw no one there" : m.twin.differs ? "met a self that differs" : "met itself") : m.haul ? (m.haul.stage === "go" || m.haul.stage === "carry" ? "moves matter itself" : "tests its law") : m.blamed && w.t - m.blamed.t < 20 ? (m.blamed.by < 0 ? "blames no one it knows" : `knows ${w.minds[m.blamed.by].name} moved it`) : m.warned ? (m.warned.go ? "heeds its own warning" : "doubts its own future") : m.trip ? "has followed you" : m.doubted ? "doubts what it was told" : m.depth4 ? "believes there is more" : m.vanished ? (m.vanished.far ? "knows you are out of sight" : "saw you vanish") : m.asked !== undefined ? "waits: move a post or speak" : m.knows ? "knows someone is there" : m.beyond ? "knows of another world" : m.blur < 0.02 ? "senses sharply" : m.blur < 0.05 ? "senses fairly well" : "senses dimly"}`, px, 258, m.hue, 15);
        text(m.belief === null ? "Nothing has reached it yet." : `It believes signals travel ${m.belief.toFixed(0)}.`, px, 280);
        const ageOf = Math.max(0, w.t - (m.dated ?? w.t)).toFixed(0);
        text(m.belief === null ? "" : m.teller != null ? `On ${m.teller === YOU ? "your" : `${speaker(w, m.teller)}'s`} word, measured ${ageOf}s ago.` : inDark(w, m) ? `Its own measurement, ${ageOf}s old.` : "Its own measurement.", px, 298, m.teller != null ? hueOf(m.teller) : "#c9d4ee", 12);
        const due = expected(w, m);
        text(due === null ? "Expecting nothing." : due >= w.t ? `Next signal due in ${(due - w.t).toFixed(1)}s` : `Overdue by ${(w.t - due).toFixed(1)}s`, px, 316, "#c9d4ee", 12);
        const hid = (m.deep ?? []).filter((x) => x > 0);
        text(m.hush ? "A post went silent. It is finding out why." : m.odd ? "An echo was off. Law or post? It is checking." : hid.length ? `It infers a post ${hid[0].toFixed(0)} out of sight.` : m.probe ? "It called out and is timing the echo." : m.tests ? `Tests it has run itself: ${m.tests}` : m.miss === undefined ? "Dashed walls are what it predicts." : `Last one came ${Math.abs(m.miss).toFixed(1)}s ${m.miss < 0 ? "early" : "late"} (${(m.surprise ?? 0).toFixed(1)}\u00d7 its error)`, px, 333, "#7f8bb5", 11);
        text("How far it trusts", px, 358, "#7f8bb5", 12);
        [0, 1, 2, YOU].filter((who) => who !== sel).forEach((who, i) => {
            const x = px + i * 98, t = trustIn(m, who);
            text(speaker(w, who), x, 376, hueOf(who), 12);
            g.fillStyle = "#1a2250";
            g.fillRect(x, 382, 84, 6);
            g.fillStyle = t >= 0.5 ? hueOf(who) : "#ff6b81";
            g.fillRect(x, 382, 84 * t, 6);
        });
        text("What it remembers", px, 414, "#7f8bb5");
        [...m.log].reverse().forEach((e, i) => {
            const y = 434 + i * 33;
            if (y > ch - 74)
                return;
            const ahead = e.t > w.t;
            text(ahead ? `${Math.floor(e.t)}s, which has not happened` : `${Math.floor(e.t)}s`, px, y, ahead ? "#ffd36b" : "#7f8bb5", 11);
            text(e.text, px, y + 14, ahead ? "#ffd36b" : "#c9d4ee", 12);
        });
        if (away) {
            const min = (s) => s < 90 ? `${s.toFixed(0)} seconds` : s < 5400 ? `${(s / 60).toFixed(0)} minutes` : `${(s / 3600).toFixed(0)} hours`;
            g.fillStyle = "#080b1e";
            g.fillRect(16, 60, 430, 96 + away.lines.length * 20);
            text(`You were gone ${min(away.gone)}`, 32, 86, "#ffffff", 16);
            text(away.lived < away.gone ? `The world lived ${min(away.lived)} of it` : "The world went on without you", 32, 106, "#7f8bb5");
            away.lines.forEach((l, i) => text(l, 32, 130 + i * 20, "#c9d4ee", 12));
            button("Seen", 32, 116 + away.lines.length * 20, 90, () => { away = null; });
        }
        button("Esc  leave", px, ch - 46, 110, close);
        button("Begin a new world", px + 120, ch - 46, 180, () => { w = createWorld(1 + (Date.now() % 100000)); past.length = 0; carry = null; save(); });
        if (closeOpen === close)
            raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
}
