/** Full-window view from a hovering observer outside a non-spinning black hole. r is in GM/c². */
import { encodeUniverse } from "./universe.js";
import { CRITICAL, HOLES } from "./horizon.js";
import { THEIR_LAWS, THEIR_SPACES, exoticSuns, otherShare, ringDeg, theirPull, theirSky, wormRay, wormSky } from "./wormhole.js";
import { drawOrbit, fateLine, orbit } from "./orbit.js";
import { aim, body, curveLine, drawCurve, hits, lightCurve, seenLine } from "./skyplanet.js";
import { homecoming } from "./homecoming.js";
import { openStages } from "./stages.js";
import { openRide } from "./ride.js";
import { openRealStar } from "./realstar.js";
import { openRace } from "./race.js";
import { openClusters } from "./cluster.js";
import { openLeak } from "./leak.js";
import { PULLS, whole } from "./mercury.js";
import { openYours, openStars, openSystem, openSpin, openAll, openVerdict } from "./yours.js";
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
const SPACE_NOTE = {
    3: "Their space has 3 dimensions, like ours: bending fades as 1/distance, as eclipse and radio measurements find here.",
    4: "Their space has 4 dimensions: bending fades as 1/distance², and no planet could keep a stable orbit. Only their gravity law changes, not the view; all versions are set to pull equally 10° from the mass (our choice).",
    5: "Their space has 5 dimensions: bending fades as 1/distance³, and no planet could keep a stable orbit. Only their gravity law changes, not the view; all versions are set to pull equally 10° from the mass (our choice).",
    2: "Their space has 2 dimensions: every ray bends by the same angle, however far away it passes. Only their gravity law changes, not the view; all versions are set to pull equally 10° from the mass (our choice).",
};
/** slider position t (1 = start) to signed distance from the throat, in throat radii */
export const wormPlace = (t) => Math.sinh((2 * t - 1) * Math.asinh(20));
let openRoot = null;
export function openApproach(target = 0, shared = null, ride = null) {
    if (typeof document === "undefined" || openRoot)
        return;
    const root = openRoot = document.createElement("div");
    root.style.cssText = "position:fixed;inset:0;z-index:50;background:#000;color:#e8f1ff;font:14px system-ui,sans-serif;touch-action:none";
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.style.cssText = "width:100%;height:100%;object-fit:cover;cursor:grab";
    const info = document.createElement("div"), bar = document.createElement("div");
    info.style.cssText = "position:absolute;left:20px;top:16px;line-height:1.7;text-shadow:0 0 4px #000,0 0 8px #000;pointer-events:none;background:rgba(0,0,0,0.55);padding:8px 12px;margin:-8px -12px";
    bar.style.cssText = "position:absolute;left:20px;right:20px;bottom:16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;text-shadow:0 0 4px #000";
    const make = (label, act) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.cssText = "background:#0b1622;color:#7fdbca;border:1px solid #7fdbca;padding:8px 14px;cursor:pointer;font:inherit;white-space:nowrap";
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
    let worm = false, law = 0, space = 0, at = 1, trip = null, sides = new Int8Array(0);
    const g = canvas.getContext("2d"), img = g.createImageData(W, H), d = img.data, N = 1500;
    let drop = null, frame = 0;
    const chart = document.createElement("div"), plot = document.createElement("canvas"), verdict = document.createElement("div");
    chart.style.cssText = "position:absolute;right:20px;top:16px;width:300px;padding:10px;background:rgba(4,10,18,0.9);border:1px solid #7fdbca;line-height:1.5";
    plot.width = plot.height = 300;
    plot.style.cssText = "display:block;width:160px;margin:auto";
    const curve = document.createElement("canvas"), curveText = document.createElement("div");
    curve.width = 300;
    curve.height = 90;
    curve.style.width = "100%";
    curveText.style.cssText = "font-size:12px";
    const throwIt = document.createElement("input"), throwLabel = document.createElement("label");
    throwIt.type = "range";
    throwIt.min = "50";
    throwIt.max = "160";
    throwIt.step = "1";
    throwIt.style.width = "100%";
    throwIt.setAttribute("aria-label", "Launch speed, percent of circle speed");
    const scrub = document.createElement("input"), skyLine = document.createElement("div"), scrubLabel = document.createElement("div");
    scrub.type = "range";
    scrub.oninput = () => { cancelAnimationFrame(spin); seek(Number(scrub.value) / 1000, true); };
    scrub.min = "0";
    scrub.max = "1000";
    scrub.style.width = "100%";
    scrub.setAttribute("aria-label", "Planet time");
    scrubLabel.textContent = "Drag through time and watch the sky.";
    skyLine.style.cssText = "color:#8dffc8;min-height:3em;font-size:13px";
    chart.append(verdict, plot, throwLabel, throwIt, scrubLabel, scrub, curve, skyLine, curveText);
    // Their sky without the planet, and for each of its pixels the ray's angle from the mass, direction and bending.
    let base = null, planet = null, seek = () => { };
    const rays = new Float32Array(W * H * 4);
    let lit = null;
    const glow = (path, part) => {
        const bend = THEIR_LAWS[law][1], dim = THEIR_SPACES[space], key = `${bend},${dim}`;
        if (!lit || lit.path !== path || lit.key !== key) {
            lit = { path, key, values: lightCurve(path, bend, dim), ours: lightCurve(path, 1, 3) };
            curveText.innerHTML = `${curveLine(lit.values, bend)}<br><span style="font-size:10px;opacity:0.7">Real sky: a flare like this led Hubble to a lone black hole of about 7 Suns (OGLE-2011-BLG-0462, Sahu et al. 2022); weighing it also took the star's tiny shift in position.</span>`;
        }
        drawCurve(curve.getContext("2d"), lit.values, lit.ours, part);
    };
    let route = [];
    const paint = () => {
        if (!worm || !base)
            return;
        d.set(base);
        if (planet)
            for (let i = 0; i < W * H; i++) {
                const j = i * 4, th = rays[j];
                if (th && hits(th, rays[j + 1], rays[j + 2], rays[j + 3], planet)) {
                    d[j] = 110;
                    d[j + 1] = 255;
                    d[j + 2] = 185;
                }
            }
        g.putImageData(img, 0, 0);
    };
    const NUDGES = [["OFF", 0], ["3% SLOW", 0.97], ["3% FAST", 1.03]];
    let nudge = 0, spin = 0, speed = 1;
    let trails = [];
    const keep = () => {
        const dim = THEIR_SPACES[space], { path } = orbit(dim, speed);
        trails = [...trails.slice(-4), { dim, path }];
    };
    const launch = (still = false) => {
        cancelAnimationFrame(spin);
        chart.hidden = !nudge;
        info.style.maxWidth = nudge ? "min(400px, calc(50% - 190px))" : "";
        if (!nudge) {
            trails = [];
            planet = null;
            return;
        }
        const dim = THEIR_SPACES[space], o = orbit(dim, speed), percent = Math.round(speed * 100), old = trails.filter((t) => t.dim === dim).map((t) => t.path), began = performance.now(), pen = plot.getContext("2d");
        const show = (part, held = false) => {
            planet = body(o.path, part);
            paint();
            route = o.path;
            glow(route, part);
            skyLine.textContent = `In their sky (green): ${seenLine(planet, THEIR_LAWS[law][1], dim)}`;
            scrub.value = String(Math.round(part * 1000));
            drawOrbit(pen, o, part, old);
            throwIt.value = String(percent);
            planetButton.textContent = `PLANET: ${percent === Math.round(NUDGES[nudge][1] * 100) ? NUDGES[nudge][0] : percent + "%"}`;
            throwLabel.textContent = `Throw it: ${percent}% of circle speed. Faint lines are earlier throws.`;
            verdict.innerHTML = `<b style="color:#ffd278">A planet around their mass, ${dim}D</b><br><b>${part === 1 && dim > 3 && speed === 1 ? "KNIFE EDGE: a perfect circle, but any nudge ends it" : held && part < 1 ? "Paused" : fateLine(o, part)}</b><br><span style="font-size:11px;opacity:0.75">Top view of its orbit. Dashed: a perfect circle. Newton's pull, so the light-bending setting does not touch its path, only how you see it.</span>`;
        };
        const tick = (now) => {
            const part = still ? 1 : Math.max(0, Math.min(1, (now - began) / (2400 * o.time / Math.PI)));
            show(part);
            if (part < 1)
                spin = requestAnimationFrame(tick);
        };
        seek = show;
        tick(began);
    };
    throwIt.oninput = () => { speed = Number(throwIt.value) / 100; launch(true); };
    throwIt.onchange = () => { launch(); keep(); };
    const move = (by) => { if (worm) {
        trip = null;
        at = Math.min(1, Math.max(0, at + by));
    }
    else if (!drop)
        t = Math.min(1, Math.max(0, t + by)); };
    let real = null;
    const shutReal = () => { real?.close(); real = null; info.hidden = false; chart.hidden = !nudge; };
    const draw = () => {
        if (real && !worm)
            shutReal();
        real?.set(law, space);
        starButton.hidden = !worm;
        info.hidden = !!real;
        chart.hidden = !!real || !nudge;
        fallButton.hidden = otherButton.hidden = worm;
        lightButton.hidden = worm;
        flyButton.hidden = !worm;
        spaceButton.hidden = !worm;
        spaceButton.textContent = `THEIR SPACE: ${THEIR_SPACES[space]}D`;
        theirButton.hidden = !worm;
        planetButton.hidden = !worm;
        planetButton.textContent = `PLANET: ${NUDGES[nudge][0]}`;
        theirButton.textContent = `THEIR GRAVITY: ${THEIR_LAWS[law][0]}`;
        wormButton.textContent = worm ? "BLACK HOLE" : "WORMHOLE";
        shareButton.hidden = rideButton.hidden = !worm;
        farEnd.textContent = worm ? "HOME" : "FAR";
        nearEnd.textContent = worm ? "OTHER SIDE" : "HORIZON";
        if (worm) {
            drawWorm();
            return;
        }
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
    const drawWorm = () => {
        const l = wormPlace(at);
        if (built !== 1000 + at) {
            sides = new Int8Array(N + 1);
            table = Array.from({ length: N + 1 }, (_, i) => { const q = wormRay(l, i / N * Math.PI); sides[i] = q.side; return Math.PI - q.sweep; });
            built = 1000 + at;
        }
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        for (let py = 0, i = 0; py < H; py++)
            for (let px = 0; px < W; px++, i += 4) {
                const x = px - W / 2 + 0.5, y = py - H / 2 + 0.5, rho = Math.hypot(x, y), turn = Math.min(Math.PI, rho / (W / 2) * 1.92);
                const k = Math.round((back ? Math.PI - turn : turn) / Math.PI * N), psi = table[k];
                const s = Math.sin(psi), vx = s * x / rho, vy = s * y / rho, vz = Math.cos(psi), ry = vy * cp - vz * sp, rz = vy * sp + vz * cp;
                const lon = (Math.atan2(vx, rz) + yaw) * 57.2958, lat = Math.asin(Math.max(-1, Math.min(1, ry))) * 57.2958;
                const c = sides[k] === 1 ? wormSky(1, lon, lat) : theirSky(lon, lat, THEIR_LAWS[law][1], THEIR_SPACES[space]);
                if (sides[k] === 1)
                    rays[i] = 0;
                else {
                    const [th, ux, uy] = aim(lon, lat);
                    rays[i] = th;
                    rays[i + 1] = ux;
                    rays[i + 2] = uy;
                    rays[i + 3] = theirPull(th, THEIR_LAWS[law][1], THEIR_SPACES[space]);
                }
                d[i] = c[0];
                d[i + 1] = c[1];
                d[i + 2] = c[2];
                d[i + 3] = 255;
            }
        base = d.slice();
        paint();
        if (planet) {
            skyLine.textContent = `In their sky (green): ${seenLine(planet, THEIR_LAWS[law][1], THEIR_SPACES[space])}`;
            glow(route, Number(scrub.value) / 1000);
        }
        slider.value = String(Math.round((1 - at) * 1000));
        slider.disabled = false;
        flyButton.textContent = trip ? "STOP" : at < 0.5 ? "FLY HOME" : "FLY THROUGH";
        const where = Math.abs(l) < 0.05 ? "You are in the throat" : `${Math.abs(l).toFixed(2)} throat radii from the throat, ${l > 0 ? "on the home side" : "on the OTHER SIDE"}`;
        if (nudge) {
            info.innerHTML = `<b style="font-size:20px">WHAT IF their planet crossed your sky?</b><br>${where}<br>Their gravity: ${THEIR_LAWS[law][0]}, ${THEIR_SPACES[space]}D<br>` +
                `<span style="font-size:11px;opacity:0.75">The green planet orbits the dark mass, nearly edge on to you. Each image is traced ray by ray with the weak-field bending used for the galaxy. Planet, mass and distances invented; light delay ignored.` +
                `${back ? " You are facing away from it: press TURN AROUND." : ""}</span>`;
            return;
        }
        info.innerHTML = `<b style="font-size:20px">WHAT IF there were a way through?</b><br>${where}<br>` +
            `The other universe fills ${(otherShare(l) * 100).toFixed(1)}% of your sky<br>No pull, no tides, clocks agree everywhere<br>` +
            `The price: a 1 km throat needs minus ${exoticSuns(1000).toFixed(2)} Suns of mass. No such matter is known.<br>` +
            `Looked for: no double images among about 50,000 quasars, so giant ones are rare or absent (Takahashi and Asada 2013)<br>` +
            `<span style="font-size:11px;opacity:0.75">Ellis wormhole, a real solution of Einstein gravity with invented matter. Both skies invented. ` +
            `${l > 0 ? (back ? "Home sky. The wormhole is behind you." : "Round window: the other sky. Cyan grid: home.")
                : back ? "Round window: home. Press TURN AROUND to face the other sky." : "The other sky. Home is behind you: press TURN AROUND."}</span>` +
            `<br><b style="color:#ffd278">Their gravity: ${THEIR_LAWS[law][0]}. ` + (THEIR_LAWS[law][1] ? `Their hidden mass smears the galaxy behind it into a ring ${ringDeg(THEIR_LAWS[law][1], THEIR_SPACES[space]).toFixed(1)}° in radius.` : "Their mass bends nothing: the galaxy behind it shows as it is.") +
            ` ${SPACE_NOTE[THEIR_SPACES[space]]}` +
            `</b><br><span style="font-size:11px;opacity:0.75">Mass and galaxy invented; bending is the weak-field formula, black where it breaks down.</span>`;
    };
    const sail = (now) => {
        if (!trip)
            return;
        const k = Math.min(1, (now - trip.began) / 16000), to = trip.from < 0.5 ? 1 : 0;
        at = trip.from + (to - trip.from) * k;
        if (k >= 1)
            trip = null;
        draw();
        if (trip)
            frame = requestAnimationFrame(sail);
        else if (away && at > 0.99) {
            arrive(away);
            away = null;
        }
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
    const fallButton = let_;
    const flyButton = make("FLY THROUGH", () => {
        cancelAnimationFrame(frame);
        if (trip) {
            trip = null;
            return;
        }
        trip = { from: at, began: performance.now() };
        back = false;
        frame = requestAnimationFrame(sail);
    });
    const otherButton = make("OTHER BLACK HOLE", () => { target = 1 - target; });
    make("TURN AROUND", () => { back = !back; });
    const wormButton = make("WORMHOLE", () => { cancelAnimationFrame(frame); drop = trip = null; worm = !worm; at = 0.82; back = false; yaw = 0; pitch = 0; built = -1; nudge = 0; launch(); });
    const spaceButton = make("THEIR SPACE", () => {
        if (at < 0.5)
            space = (space + 1) % THEIR_SPACES.length;
        else {
            cancelAnimationFrame(frame);
            trip = null;
            at = 0.2;
        }
        back = false;
        yaw = 0;
        pitch = 0;
        launch();
    });
    const planetButton = make("PLANET", () => {
        nudge = (nudge + 1) % NUDGES.length;
        speed = NUDGES[nudge][1];
        if (at >= 0.5) {
            cancelAnimationFrame(frame);
            trip = null;
            at = 0.2;
            back = false;
            yaw = 0;
            pitch = 0;
        }
        launch();
        if (nudge)
            keep();
    });
    const theirButton = make("THEIR GRAVITY", () => {
        if (at < 0.5)
            law = (law + 1) % THEIR_LAWS.length;
        else {
            cancelAnimationFrame(frame);
            trip = null;
            at = 0.2;
        }
        back = false;
        yaw = 0;
        pitch = 0;
    });
    let riding = null;
    const getOff = () => { riding?.(); riding = null; };
    let away = null;
    const arrive = (left) => {
        const card = document.createElement("div"), shut = document.createElement("button");
        card.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,90%);z-index:5;background:rgba(4,10,18,0.94);border:1px solid #7fdbca;color:#e8f1ff;padding:20px 24px;line-height:1.6";
        card.innerHTML = `<b style="font-size:22px">YOU ARE HOME</b>` + homecoming(left.law, left.space, left.speed).map((l) => `<p>${l}</p>`).join("");
        shut.style.cssText = "background:#0b1622;color:#7fdbca;border:1px solid #7fdbca;padding:8px 14px;cursor:pointer;font:inherit";
        shut.textContent = "CLOSE";
        shut.onclick = () => card.remove();
        card.append(shut);
        root.append(card);
    };
    const flyHome = (left) => {
        getOff();
        shutReal();
        cancelAnimationFrame(frame);
        ({ law, space } = left);
        away = left;
        nudge = 0;
        launch();
        at = 0.2;
        back = false;
        yaw = 0;
        pitch = 0;
        built = -1;
        trip = { from: at, began: performance.now() };
        frame = requestAnimationFrame(sail);
    };
    const rideButton = make("RIDE THE PLANET", () => { cancelAnimationFrame(frame); trip = null; riding = openRide({ law, space, speed: nudge ? speed : 1.03 }, getOff, flyHome); });
    const lightButton = make("TRUE LIGHT: ON", () => { light = !light; });
    const shareButton = make("COPY THIS UNIVERSE", () => {
        const code = encodeUniverse({ law, space, speed: nudge ? Math.round(speed * 100) : 0, part: nudge ? Number(scrub.value) : 0, at: Math.round(at * 1000), yaw: Math.round(yaw * 1000), pitch: Math.round(pitch * 1000), back });
        const link = `${location.origin}${location.pathname}#u=${code}`, say = (text) => { shareButton.textContent = text; setTimeout(() => { shareButton.textContent = "COPY THIS UNIVERSE"; }, 2500); };
        const fail = () => { history.replaceState(null, "", link); say("LINK IS IN THE ADDRESS BAR"); };
        if (navigator.clipboard)
            navigator.clipboard.writeText(link).then(() => say("LINK COPIED"), fail);
        else
            fail();
    });
    const starButton = make("REAL STAR", () => {
        if (real) {
            shutReal();
            return;
        }
        cancelAnimationFrame(frame);
        trip = null;
        at = 0.2;
        back = false;
        yaw = 0;
        pitch = 0;
        nudge = 0;
        launch();
        const then = starFrom;
        starFrom = null;
        real = openRealStar(root, law, space, (l, s) => { law = l; space = s; draw(); }, () => { shutReal(); draw(); then?.(); }, !!then);
    });
    let race = null, starFrom = null;
    make("GRAVITY RACE", () => { cancelAnimationFrame(frame); trip = null; drop = null; race = openRace(root, () => { race = null; draw(); }); });
    make("GRAVITY LEAK", () => { cancelAnimationFrame(frame); trip = null; drop = null; race = openLeak(root, () => { race = null; draw(); }); });
    // one universe, every test; leaving a test comes back to it
    const yours = () => { cancelAnimationFrame(frame); shutReal(); trip = null; drop = null; race = openYours(root, () => { race = null; draw(); }, stepIn); };
    const stepIn = (test, u) => {
        const back = () => { race = null; yours(); };
        if (test === 0)
            race = openStars(root, u.law, back, whole(u.pull) ? PULLS[u.pull][1] + 3 : 3);
        else if (test === 1)
            race = openRace(root, back, u.speed);
        else if (test === 2)
            race = openLeak(root, back, u.dims, u.start);
        else if (test === 4)
            race = openSystem(root, u.pull, back);
        else if (test === 5)
            race = openSpin(root, back, u);
        else if (test === 6)
            race = openVerdict(root, back);
        else {
            race = null;
            if (!worm)
                wormButton.click();
            law = u.law;
            space = whole(u.pull) ? THEIR_SPACES.indexOf(PULLS[u.pull][1] + 3) : 0;
            draw();
            starFrom = yours;
            starButton.click();
        }
    };
    make("YOUR UNIVERSE", yours);
    make("THEIR GALAXY", () => { cancelAnimationFrame(frame); shutReal(); trip = null; drop = null; race = openSpin(root, () => { race = null; draw(); }); });
    make("EVERY GALAXY", () => { cancelAnimationFrame(frame); shutReal(); trip = null; drop = null; race = openAll(root, () => { race = null; draw(); }); });
    make("GALAXY CLUSTERS", () => { cancelAnimationFrame(frame); shutReal(); trip = null; drop = null; race = openClusters(root, () => { race = null; draw(); }); });
    make("HOW IT WORKS", () => openStages(root, worm ? (nudge ? 3 : 2) : drop ? 1 : 0));
    const farEnd = document.createElement("span"), nearEnd = document.createElement("span");
    const track = document.createElement("div");
    track.style.cssText = "flex:1 0 320px;display:flex;gap:10px;align-items:center";
    track.append(farEnd, slider, nearEnd);
    bar.append(track);
    slider.oninput = () => { const v = 1 - Number(slider.value) / 1000; if (worm) {
        trip = null;
        at = v;
    }
    else
        t = v; draw(); };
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
        if (riding) {
            if (e.key === "Escape")
                getOff();
            return;
        }
        if (race) {
            if (e.key === "Escape")
                race();
            return;
        }
        if (e.key === "Escape") {
            if (real) {
                shutReal();
                draw();
            }
            else
                close();
        }
        else if (e.key === "w" || e.key === "ArrowUp") {
            move(-0.02);
            draw();
        }
        else if (e.key === "s" || e.key === "ArrowDown") {
            move(0.02);
            draw();
        }
    };
    const close = () => { race?.(); getOff(); shutReal(); cancelAnimationFrame(frame); cancelAnimationFrame(spin); window.removeEventListener("keydown", key, true); root.remove(); openRoot = null; };
    window.addEventListener("keydown", key, true);
    chart.hidden = true;
    root.append(canvas, info, bar, chart);
    document.body.appendChild(root);
    if (shared) {
        worm = true;
        ({ law, space, back } = shared);
        at = shared.at / 1000;
        yaw = shared.yaw / 1000;
        pitch = shared.pitch / 1000;
    }
    draw();
    if (shared?.speed) {
        speed = shared.speed / 100;
        nudge = speed < 1 ? 1 : 2;
        launch(true);
        keep();
        seek(shared.part / 1000, true);
        draw();
    }
    if (ride) {
        cancelAnimationFrame(frame);
        riding = openRide({ law: ride.law, space: ride.space, speed: ride.speed / 100, saved: ride }, getOff, flyHome);
    }
}
