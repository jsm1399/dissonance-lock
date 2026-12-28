/** The view from inside: you walk the field, the minds go on whether you watch or not. */
import { BEACONS, H, SPEEDS, W, createWorld, send, step } from "./habitat.js";
const KEY = "dissonance-lock-habitat";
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
    let w = load(), sel = 0, last = performance.now(), saved = last, raf = 0, sentAt = -9;
    const you = { x: W / 2, y: H / 2 };
    const held = new Set();
    let view = { s: 1, x: 0, y: 0 };
    let buttons = [];
    const save = () => { try {
        localStorage.setItem(KEY, JSON.stringify(w));
    }
    catch { /* not kept */ } };
    const law = (d) => {
        const i = SPEEDS.indexOf(w.speed);
        w.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + d))];
    };
    const shout = () => { if (w.t - sentAt > 0.6) {
        sentAt = w.t;
        send(w, you.x, you.y, true);
    } };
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
        else if (e.repeat)
            return;
        else if (k === "q")
            law(-1);
        else if (k === "e")
            law(1);
        else if (k === " ")
            shout();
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
        const x = (e.offsetX - view.x) / view.s, y = (e.offsetY - view.y) / view.s;
        const i = w.minds.findIndex((m) => Math.hypot(m.x - x, m.y - y) < 30);
        if (i >= 0)
            sel = i;
    });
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
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
        last = now;
        const axis = (a, b) => Number(held.has(b)) - Number(held.has(a));
        you.x = Math.max(10, Math.min(W - 10, you.x + 150 * dt * (axis("a", "d") || axis("arrowleft", "arrowright"))));
        you.y = Math.max(10, Math.min(H - 10, you.y + 150 * dt * (axis("w", "s") || axis("arrowup", "arrowdown"))));
        step(w, dt);
        if (now - saved > 3000) {
            saved = now;
            save();
        }
        const ratio = devicePixelRatio || 1, cw = innerWidth, ch = innerHeight, side = 340;
        if (canvas.width !== Math.round(cw * ratio) || canvas.height !== Math.round(ch * ratio)) {
            canvas.width = Math.round(cw * ratio);
            canvas.height = Math.round(ch * ratio);
            canvas.style.width = `${cw}px`;
            canvas.style.height = `${ch}px`;
        }
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        g.fillStyle = "#080a1a";
        g.fillRect(0, 0, cw, ch);
        const s = Math.min((cw - side - 32) / W, (ch - 96) / H);
        view = { s, x: 16 + (cw - side - 32 - W * s) / 2, y: 56 + Math.max(0, (ch - 96 - H * s) / 2) };
        const m = w.minds[sel];
        g.save();
        g.translate(view.x, view.y);
        g.scale(s, s);
        g.beginPath();
        g.rect(0, 0, W, H);
        g.clip();
        g.fillStyle = "#0c1028";
        g.fillRect(0, 0, W, H);
        g.fillStyle = "#26305c";
        for (let x = 30; x < W; x += 40)
            for (let y = 20; y < H; y += 40)
                g.fillRect(x, y, 1.5, 1.5);
        for (const p of w.pulses) {
            g.globalAlpha = Math.max(0.3, 1 - p.r / 1400);
            ring(p.x, p.y, p.r, p.yours ? "#ffffff" : "#8ea2ff");
            // where the chosen mind thinks this pulse has got to
            if (m.belief !== null)
                ring(p.x, p.y, m.belief * (w.t - p.t0), m.hue, [3, 7]);
        }
        g.globalAlpha = 1;
        for (const [x, y] of BEACONS) {
            g.fillStyle = "#8a9cf0";
            g.fillRect(x - 5, y - 5, 10, 10);
        }
        w.minds.forEach((o, i) => {
            const shocked = w.t - o.shock < 1.5;
            g.fillStyle = o.hue;
            g.beginPath();
            g.arc(o.x, o.y, 11, 0, Math.PI * 2);
            g.fill();
            if (i === sel)
                ring(o.x, o.y, 20, o.hue);
            if (shocked)
                ring(o.x, o.y, 20 + ((w.t - o.shock) * 30), "#ff6b81");
            text(`${o.name} ${o.belief === null ? "?" : o.belief.toFixed(0)}${shocked ? " !" : ""}`, o.x - 26, o.y - 26, shocked ? "#ff6b81" : o.hue, 15);
        });
        g.fillStyle = "#ffffff";
        g.save();
        g.translate(you.x, you.y);
        g.rotate(Math.PI / 4);
        g.fillRect(-7, -7, 14, 14);
        g.restore();
        text("you", you.x - 12, you.y + 26, "#ffffff");
        g.restore();
        buttons = [];
        text("The Inhabitants", 16, 34, "#eef2ff", 22);
        text("WASD walk   space send a signal   click a mind", 230, 33, "#7f8bb5");
        const px = cw - side + 8;
        text("The law of this world", px, 74, "#7f8bb5");
        text(`Signals travel ${w.speed}`, px, 100, "#eef2ff", 19);
        button("Q  slower", px, 114, 110, () => law(-1));
        button("E  faster", px + 120, 114, 110, () => law(1));
        w.minds.forEach((o, i) => button(o.name, px + i * 78, 170, 70, () => { sel = i; }));
        text(`${m.name} senses ${m.blur < 0.02 ? "sharply" : m.blur < 0.05 ? "fairly well" : "dimly"}`, px, 232, m.hue, 15);
        text(m.belief === null ? "Nothing has reached it yet." : `It believes signals travel ${m.belief.toFixed(0)}.`, px, 256);
        text(`Learned from ${m.count} arrivals. Dashed rings`, px, 278, "#7f8bb5");
        text("show where it thinks each signal is.", px, 295, "#7f8bb5");
        text("What it remembers", px, 328, "#7f8bb5");
        [...m.log].reverse().forEach((e, i) => {
            const y = 350 + i * 36;
            if (y > ch - 70)
                return;
            text(`${Math.floor(e.t)}s`, px, y, "#7f8bb5", 11);
            text(e.text, px, y + 15, "#c9d4ee", 12);
        });
        button("Esc  leave", px, ch - 46, 110, close);
        button("Begin a new world", px + 120, ch - 46, 180, () => { w = createWorld(1 + (Date.now() % 100000)); save(); });
        if (closeOpen === close)
            raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
}
