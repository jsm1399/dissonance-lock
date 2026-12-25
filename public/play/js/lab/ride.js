/** RIDE THE PLANET: their sky seen from the orbiting planet, facing the mass it circles. */
import { THEIR_LAWS, THEIR_SPACES, theirPull, wormSky } from "./wormhole.js";
import { drawOrbit, fateLine, orbit } from "./orbit.js";
import { REACH } from "./skyplanet.js";
import { encodeRide } from "./universe.js";
import { openStages } from "./stages.js";
import { ourSky } from "./skystars.js";
const D = Math.PI / 180;
/** bending seen at angle th from the mass by a viewer `far` from it (1 = the usual viewing distance) */
const bent = (th, bend, dim, far) => theirPull(th, bend, dim) * Math.pow(far, 2 - dim);
/** colour along a unit view direction (z = at the mass); phi = how far round the orbit the viewer is */
export function rideSky(x, y, z, bend, dim, far, phi, ours = false) {
    const th = Math.max(1e-6, Math.acos(Math.max(-1, Math.min(1, z)))), from = th - bent(th, bend, dim, far);
    if (from < -0.6)
        return [0, 0, 0];
    const h = Math.hypot(x, y) || 1, s = Math.sin(from), a = s * x / h, up = s * y / h, f = Math.cos(from);
    const X = a * Math.cos(phi) + f * Math.sin(phi), Z = f * Math.cos(phi) - a * Math.sin(phi);
    // Our sky: north up, east left, Orion (RA 84.053) behind the mass at the start.
    if (ours)
        return ourSky(84.053 - Math.atan2(X, Z) / D, -Math.asin(Math.max(-1, Math.min(1, up))) / D);
    if (Z > Math.cos(4 * D))
        return [255, 205, 95];
    return wormSky(-1, Math.atan2(X, Z) / D + 180, Math.asin(Math.max(-1, Math.min(1, up))) / D);
}
/** angular radius of the ring when the galaxy is exactly behind the mass */
export function rideRing(bend, dim, far) {
    let lo = 0, hi = 3;
    for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        if (m < bent(m, bend, dim, far))
            lo = m;
        else
            hi = m;
    }
    return lo / D;
}
const W = 320, H = 180, TURN = 16000;
export function openRide(start, done, home) {
    let { law, space, speed } = start, yaw = 0, pitch = 0, clock = 0, last = performance.now(), going = true, frame = 0, held = null;
    let o = orbit(THEIR_SPACES[space], speed);
    const el = (tag, css) => { const e = document.createElement(tag); e.style.cssText = css; return e; };
    const root = el("div", "position:fixed;inset:0;z-index:60;background:#000;color:#e8f1ff;font:14px system-ui,sans-serif;touch-action:none");
    const canvas = el("canvas", "width:100%;height:100%;object-fit:cover;cursor:grab"), map = el("canvas", "position:absolute;right:20px;top:16px;width:160px;background:rgba(4,10,18,0.9);border:1px solid #7fdbca");
    const info = el("div", "position:absolute;left:20px;top:16px;max-width:400px;line-height:1.7;background:rgba(0,0,0,0.6);padding:8px 12px;pointer-events:none");
    const bar = el("div", "position:absolute;left:20px;right:20px;bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center");
    canvas.width = W;
    canvas.height = H;
    map.width = map.height = 300;
    const g = canvas.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    const make = (act) => {
        const b = el("button", "background:#0b1622;color:#7fdbca;border:1px solid #7fdbca;padding:8px 14px;cursor:pointer;font:inherit");
        b.onclick = () => { act(); b.blur(); };
        bar.appendChild(b);
        return b;
    };
    const rethrow = () => { o = orbit(THEIR_SPACES[space], speed); clock = 0; };
    make(done).textContent = "GET OFF (Esc)";
    if (home)
        make(() => home({ law, space, speed })).textContent = "FLY HOME";
    make(() => openStages(root, 4)).textContent = "HOW IT WORKS";
    const hold = make(() => { going = !going; });
    const gravity = make(() => { law = (law + 1) % THEIR_LAWS.length; });
    const room = make(() => { space = (space + 1) % THEIR_SPACES.length; rethrow(); });
    let ours = false;
    const sky = make(() => { ours = !ours; if (ours) {
        clock = 0;
        going = false;
        yaw = pitch = 0;
    }
    else
        going = true; });
    const saved = start.saved;
    if (saved) {
        yaw = saved.yaw / 1000;
        pitch = saved.pitch / 1000;
        ours = saved.ours;
        going = false;
        clock = saved.phase / 1000 * o.time / (2 * Math.PI) * TURN;
    }
    const share = make(() => {
        const total = o.time / (2 * Math.PI) * TURN;
        const code = encodeRide({ law, space, speed: Math.round(speed * 100), phase: Math.round(1000 * Math.min(1, (clock % (total + (o.fate === "holds" ? 0 : 2500))) / total)), yaw: Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 1000), pitch: Math.round(pitch * 1000), ours });
        const link = `${location.origin}${location.pathname}#r=${code}`, say = (t) => { share.textContent = t; setTimeout(() => { share.textContent = "COPY THIS RIDE"; }, 2500); };
        const fail = () => { history.replaceState(null, "", link); say("LINK IS IN THE ADDRESS BAR"); };
        if (navigator.clipboard)
            navigator.clipboard.writeText(link).then(() => say("LINK COPIED"), fail);
        else
            fail();
    });
    share.textContent = "COPY THIS RIDE";
    const label = el("span", ""), throwIt = el("input", "flex:1;min-width:200px");
    throwIt.type = "range";
    throwIt.min = "50";
    throwIt.max = "160";
    throwIt.value = String(Math.round(speed * 100));
    throwIt.setAttribute("aria-label", "Ride launch speed");
    throwIt.oninput = () => { speed = Number(throwIt.value) / 100; rethrow(); };
    bar.append(label, throwIt);
    const tick = (now) => {
        if (going)
            clock += Math.max(0, Math.min(100, now - last));
        last = now;
        const total = o.time / (2 * Math.PI) * TURN, part = Math.min(1, (clock % (total + (o.fate === "holds" ? 0 : 2500))) / total);
        const f = part * (o.path.length - 1), i0 = Math.floor(f), p = o.path[i0], q = o.path[Math.min(o.path.length - 1, i0 + 1)];
        const px = p[0] + (q[0] - p[0]) * (f - i0), py = p[1] + (q[1] - p[1]) * (f - i0), phi = Math.atan2(py, px), r = Math.hypot(px, py);
        const bend = THEIR_LAWS[law][1], dim = THEIR_SPACES[space], far = REACH * r, cp = Math.cos(pitch), sp = Math.sin(pitch), cw = Math.cos(yaw), sw = Math.sin(yaw);
        for (let y = 0, i = 0; y < H; y++)
            for (let x = 0; x < W; x++, i += 4) {
                const a = x - W / 2 + 0.5, b = y - H / 2 + 0.5, rho = Math.hypot(a, b), turn = rho / (W / 2), s = Math.sin(turn) / rho;
                const vx = s * a, vy = s * b, vz = Math.cos(turn), ry = vy * cp - vz * sp, rz = vy * sp + vz * cp;
                const c = rideSky(vx * cw + rz * sw, ry, rz * cw - vx * sw, bend, dim, far, phi, ours);
                d[i] = c[0];
                d[i + 1] = c[1];
                d[i + 2] = c[2];
                d[i + 3] = 255;
            }
        g.putImageData(img, 0, 0);
        drawOrbit(map.getContext("2d"), o, part);
        hold.textContent = going ? "HOLD" : "GO ON";
        gravity.textContent = `THEIR GRAVITY: ${THEIR_LAWS[law][0]}`;
        room.textContent = `THEIR SPACE: ${dim}D`;
        sky.textContent = `SKY: ${ours ? "OURS" : "THEIRS"}`;
        label.textContent = `Throw: ${Math.round(speed * 100)}% of circle speed`;
        const off = Math.abs(phi) / D, ring = rideRing(bend, dim, far);
        info.innerHTML = `<b style="font-size:20px">WHAT IF you lived on that planet?</b><br>${part < 1 ? "Riding" : fateLine(o, 1)}<br>` +
            `Distance to the mass: ${r.toFixed(2)} × your starting orbit<br>${ours ? "Our real stars: Orion" : "Galaxy (gold)"} is ${off.toFixed(0)}° from straight behind the mass<br>` +
            (bend ? `Ring radius if lined up from here: ${ring.toFixed(1)}°` : "Their mass bends nothing: the sky only turns") +
            `<br><span style="font-size:11px;opacity:0.75">You always face the mass. Drag to look around. ${ours ? "Star positions: IAU Catalog of Star Names; lines drawn by us; THEIR GRAVITY: NONE shows them unbent. Invented mass;" : "Invented mass, galaxy and distances;"} weak-field bending scaled to your distance, black where it breaks down. Left out: light delay, the planet itself, and effects of your own speed.</span>`;
        frame = requestAnimationFrame(tick);
    };
    canvas.onpointerdown = (e) => { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointerup = () => { held = null; };
    canvas.onpointermove = (e) => {
        if (!held)
            return;
        yaw -= (e.clientX - held[0]) * 0.003;
        pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - held[1]) * 0.003));
        held = [e.clientX, e.clientY];
    };
    root.append(canvas, info, map, bar);
    document.body.appendChild(root);
    tick(last);
    return () => { cancelAnimationFrame(frame); root.remove(); };
}
