/** Full-window view from a hovering observer outside a non-spinning black hole. r is in GM/c². */
import { CRITICAL, HOLES } from "./horizon.js";
import { fallRadius, fallSky, fallTime, seen, shift } from "./fall.js";
/** local angle (from "straight at the hole") of the shadow's edge */
export function shadowEdge(r) {
    const a = Math.asin(Math.min(1, CRITICAL * Math.sqrt(1 - 2 / r) / r));
    return r >= 3 ? a : Math.PI - a;
}
/** where on the far sky the ray seen at angle th comes from; null = from the hole */
export function skyAngle(r, th) {
    if (th <= shadowEdge(r))
        return null;
    const u0 = 1 / r, b = Math.max(1e-6, r * Math.sin(th) / Math.sqrt(1 - 2 / r)), k = 1 / (b * b);
    const f = (u) => k - u * u + 2 * u * u * u;
    let top = u0;
    if (r > 3 && b > CRITICAL) {
        let lo = u0, hi = 1 / 3;
        for (let i = 0; i < 45; i++) {
            const m = (lo + hi) / 2;
            if (f(m) > 0)
                lo = m;
            else
                hi = m;
        }
        top = lo;
    }
    const part = (from, to) => {
        const a = Math.sqrt(Math.max(0, top - to)), step = (Math.sqrt(top - from) - a) / 300;
        let s = 0;
        for (let i = 0; i < 300; i++) {
            const t = a + (i + 0.5) * step;
            s += 2 * t * step / Math.sqrt(Math.max(1e-15, f(top - t * t)));
        }
        return s;
    };
    const phi = th < Math.PI / 2 ? part(u0, top) + part(0, top) : part(0, u0);
    return Math.PI - phi;
}
export function readings(r, target) {
    const slow = Math.sqrt(1 - 2 / r), rg = HOLES[target].mass * 1476.625;
    return { horizons: r / 2, black: (1 - Math.cos(shadowEdge(r))) / 2, clock: 1 / slow, g: 8.98755e16 / (rg * r * r * slow) / 9.80665 };
}
const W = 480, H = 270;
const distance = (t) => 2 + 0.02 * Math.pow(1900, t);
let openRoot = null;
export function openApproach(target = 0) {
    if (typeof document === "undefined" || openRoot)
        return;
    const root = openRoot = document.createElement("div");
    root.style.cssText = "position:fixed;inset:0;z-index:50;background:#000;color:#e8f1ff;font:14px system-ui,sans-serif;touch-action:none";
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.style.cssText = "width:100%;height:100%;object-fit:cover;cursor:grab";
    const info = document.createElement("div"), bar = document.createElement("div");
    info.style.cssText = "position:absolute;left:20px;top:16px;line-height:1.7;text-shadow:0 0 4px #000,0 0 8px #000;pointer-events:none";
    bar.style.cssText = "position:absolute;left:20px;right:20px;bottom:16px;display:flex;gap:10px;align-items:center;text-shadow:0 0 4px #000";
    const make = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "background:#0b1622;color:#7fdbca;border:1px solid #7fdbca;padding:8px 14px;cursor:pointer;font:inherit";
        b.onclick = () => { act(); b.blur(); draw(); };
        bar.appendChild(b);
        return b;
    };
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "1000";
    slider.style.flex = "1";
    let t = 0.82, yaw = 0, pitch = 0, back = false, light = true, table = [], built = -1, held = null;
    const g = canvas.getContext("2d"), img = g.createImageData(W, H), d = img.data, N = 1500;
    let drop = null, frame = 0;
    const move = (by) => { if (!drop)
        t = Math.min(1, Math.max(0, t + by)); };
    const draw = () => {
        const f = drop, r = f ? fallRadius(f.r0, f.eta) : distance(t), stamp = f ? -r : r;
        if (built !== stamp) {
            table = Array.from({ length: N + 1 }, (_, i) => f ? fallSky(r, f.r0, i / N * Math.PI) : skyAngle(r, i / N * Math.PI));
            built = stamp;
        }
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        for (let py = 0, i = 0; py < H; py++)
            for (let px = 0; px < W; px++, i += 4) {
                const x = px - W / 2 + 0.5, y = py - H / 2 + 0.5, rho = Math.hypot(x, y), turn = Math.min(Math.PI, rho / (W / 2) * 1.92);
                const psi = table[Math.round((back ? Math.PI - turn : turn) / Math.PI * N)];
                d[i + 3] = 255;
                if (psi === null) {
                    d[i] = d[i + 1] = d[i + 2] = 0;
                    continue;
                }
                const s = Math.sin(psi), vx = s * x / rho, vy = s * y / rho, vz = Math.cos(psi), ry = vy * cp - vz * sp, rz = vy * sp + vz * cp;
                const lon = (Math.atan2(vx, rz) + yaw) * 57.2958, lat = Math.asin(Math.max(-1, Math.min(1, ry))) * 57.2958;
                const cx = Math.floor(((lon % 360) + 360) % 360 / 5), cy = Math.floor(lat / 5);
                const h = Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453, seed = h - Math.floor(h);
                const star = seed > 0.55 && Math.hypot((((lon % 5) + 5) % 5 - 2.5) * Math.cos(lat / 57.2958), ((lat % 5) + 5) % 5 - 2.5) < 0.2 + seed * 0.6;
                const line = Math.abs(((lon % 30) + 30) % 30 - 15) > 14.6 || Math.abs(((lat % 30) + 30) % 30 - 15) > 14.6;
                const warm = vz > 0;
                let c = star ? [255, 225, 170] : line ? (warm ? [40, 120, 130] : [130, 70, 50]) : null;
                if (c && light)
                    c = seen(c, shift(r, f ? f.r0 : null, back ? Math.PI - turn : turn), star ? 3000 + (seed - 0.55) * 16000 : 5800);
                d[i] = c ? c[0] : 4;
                d[i + 1] = c ? c[1] : 7;
                d[i + 2] = c ? c[2] : 16;
            }
        g.putImageData(img, 0, 0);
        const q = readings(r, target);
        slider.value = String(Math.round((1 - t) * 1000));
        slider.disabled = !!f;
        let_.textContent = f ? "CATCH ME" : "LET GO";
        const times = (v) => `${v.toFixed(2)}×`;
        lightButton.textContent = light ? "TRUE LIGHT: ON" : "TRUE LIGHT: OFF";
        if (f) {
            const seenNow = table.flatMap((a, i) => a === null ? [] : [shift(r, f.r0, i / N * Math.PI)]);
            let all = 0, dark = 0;
            table.forEach((a, i) => { const w = Math.sin(i / N * Math.PI); all += w; if (a === null)
                dark += w; });
            const left = fallTime(f.r0, Math.PI) - fallTime(f.r0, f.eta), s = left * HOLES[target].mass * 4.925490947e-6;
            const clock = s > 7200 ? `${(s / 3600).toFixed(1)} hours` : s > 120 ? `${(s / 60).toFixed(1)} minutes` : `${s.toFixed(1)} seconds`;
            info.innerHTML = `<b style="font-size:20px">WHAT IF you let go? ${HOLES[target].name}</b><br>` +
                `Distance: ${(r / 2).toFixed(2)} horizon radii from the centre<br>Black fills ${(dark / all * 100).toFixed(1)}% of your sky<br>` +
                `Your time left before the centre: ${clock}<br>` +
                `Starlight frequency across your sky: ${times(Math.min(...seenNow))} to ${times(Math.max(...seenNow))} (above 1 is bluer, below 1 redder)<br>` +
                (r > 2 ? `Speed past a hovering ship: ${(Math.sqrt((2 / r - 2 / f.r0) / (1 - 2 / f.r0)) * 100).toFixed(1)}% of light` : `<b style="color:#ffd278">Inside the horizon. No engine can take you back.</b>`) +
                (f.eta >= f.end ? `<br><b style="color:#ffd278">Stopped just short of the centre, where tides finish you and the known laws end. CATCH ME rewinds.</b>` : "") +
                `<br><span style="font-size:11px;opacity:0.75">Einstein gravity, no spin or gas. Playback is sped up. Star temperatures invented; brightness compressed.</span>`;
            return;
        }
        info.innerHTML = `<b style="font-size:20px">WHAT IF you hovered here? ${HOLES[target].name}</b><br>` +
            `Distance: ${q.horizons.toFixed(2)} horizon radii from the centre<br>Black fills ${(q.black * 100).toFixed(1)}% of your sky<br>` +
            `Starlight arrives at ${times(shift(r, null, 0))} its frequency (bluer and brighter)<br>` +
            `1 hour for you = ${q.clock.toFixed(2)} hours far away<br>Engine thrust to stay put: ${Math.round(q.g).toLocaleString("en-US")} g<br>` +
            `<span style="font-size:11px;opacity:0.75">Einstein gravity, no spin or gas. Invented sky; grid lines mark ahead and behind. Star temperatures invented; brightness compressed.</span>` +
            (q.black > 0.7 && !back ? `<br><b style="color:#ffd278">The sky is now behind you. Press TURN AROUND.</b>` : "");
    };
    const step = (now) => {
        if (!drop)
            return;
        drop.eta = Math.min(drop.end, drop.end * (now - drop.began) / 24000);
        draw();
        if (drop && drop.eta < drop.end)
            frame = requestAnimationFrame(step);
    };
    make("LEAVE (Esc)", () => close());
    const let_ = make("LET GO", () => {
        cancelAnimationFrame(frame);
        if (drop) {
            drop = null;
            return;
        }
        const r0 = distance(t);
        drop = { r0, eta: 0, end: Math.acos(0.2 / r0 - 1), began: performance.now() };
        frame = requestAnimationFrame(step);
    });
    make("OTHER BLACK HOLE", () => { target = 1 - target; });
    make("TURN AROUND", () => { back = !back; });
    const lightButton = make("TRUE LIGHT: ON", () => { light = !light; });
    bar.append("FAR", slider, "HORIZON");
    slider.oninput = () => { t = 1 - Number(slider.value) / 1000; draw(); };
    canvas.onpointerdown = (e) => { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointerup = () => { held = null; };
    canvas.onpointermove = (e) => {
        if (!held)
            return;
        yaw -= (e.clientX - held[0]) * 0.004;
        pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - held[1]) * 0.004));
        held = [e.clientX, e.clientY];
        draw();
    };
    root.onwheel = (e) => { e.preventDefault(); move(e.deltaY * 0.0004); draw(); };
    const key = (e) => {
        e.stopImmediatePropagation();
        if (e.key === "Escape")
            close();
        else if (e.key === "w" || e.key === "ArrowUp") {
            move(-0.02);
            draw();
        }
        else if (e.key === "s" || e.key === "ArrowDown") {
            move(0.02);
            draw();
        }
    };
    const close = () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", key, true); root.remove(); openRoot = null; };
    window.addEventListener("keydown", key, true);
    root.append(canvas, info, bar);
    document.body.appendChild(root);
    draw();
}
