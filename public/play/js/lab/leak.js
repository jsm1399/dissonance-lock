// GRAVITY LEAK: let gravity spread into extra dimensions, feel the ripple of GW170817 arrive, judge it against its galaxy.
// Model: Pardo, Fishbach, Holz & Spergel 2018, JCAP 07, 048 (arXiv 1801.08160), eqs. 2 to 4.
// Ripple distance: Abbott et al. 2017, Nature 551, 85 (43.8 +2.9 -6.9 Mpc, 68.3%).
export const HEARD = 43.8, HEARD_UP = 2.9, HEARD_DOWN = 6.9;
/** NGC 4993's group, Hubble velocity and error in km/s, as used by Pardo et al. */
export const SPEED = 3017, SPEED_ERR = 250;
/** expansion rates and errors, km/s per Mpc */
export const RATES = [["supernovae", 73.24, 1.74], ["early universe", 67.74, 0.46]];
export const DIMS = [4, 4.1, 4.2, 5, 6, 7];
/** distance in Mpc where leaking starts; 0 is the paper's everywhere law */
export const STARTS = [0, 20, 100, 1000];
export const SHARP = [1, 10];
/** how many times weaker than usual the ripple is after d Mpc */
export function weaker(d, r) {
    const e = (r.dims - 4) / 2;
    if (e === 0 || d <= 0)
        return 1;
    return r.start === 0 ? Math.max(1, d ** e) : (1 + (d / r.start) ** (r.sharp * e)) ** (1 / r.sharp);
}
export function judge(r, rate = 0) {
    const [, h, hErr] = RATES[rate], galaxy = SPEED / h, rel = Math.hypot(SPEED_ERR / SPEED, hErr / h);
    const at = (d) => d * weaker(d, r);
    const sounds = at(galaxy), err = (at(galaxy * (1 + rel)) - at(galaxy * (1 - rel))) / 2;
    const sigmas = (sounds - HEARD) / Math.hypot(err, sounds > HEARD ? HEARD_UP : HEARD_DOWN);
    return { galaxy, sounds, err, sigmas, passes: Math.abs(sigmas) <= 2 };
}
export function openLeak(parent, gone, d0 = 0, s0 = 0) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;padding:10px;overflow:auto";
    c.width = 960;
    c.height = 420;
    c.style.cssText = "width:min(960px,100%,130vh);border:1px solid #24405a;flex:none";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.45;text-align:center";
    let dims = d0, start = s0, sharp = 0, rate = 0, began = performance.now(), frame = 0;
    const rule = () => ({ dims: DIMS[dims], start: STARTS[start], sharp: SHARP[sharp] });
    const button = (run) => {
        const b = document.createElement("button");
        b.style.cssText = "font:13px system-ui,sans-serif;padding:7px 12px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { run(); began = performance.now(); label(); };
        bar.append(b);
        return b;
    };
    button(() => { dims = Math.min(DIMS.length - 1, dims + 1); }).textContent = "MORE DIMENSIONS";
    button(() => { dims = Math.max(0, dims - 1); }).textContent = "FEWER DIMENSIONS";
    const from = button(() => { start = (start + 1) % STARTS.length; }), turn = button(() => { sharp = (sharp + 1) % SHARP.length; }), far = button(() => { rate = 1 - rate; });
    button(() => { }).textContent = "SEND AGAIN";
    button(() => close()).textContent = "CLOSE (Esc)";
    const label = () => {
        const r = rule(), j = judge(r, rate);
        from.textContent = `LEAK STARTS: ${r.start === 0 ? "EVERYWHERE" : `${r.start} Mpc`}`;
        turn.textContent = `TURN-ON: ${r.start === 0 ? "n/a" : r.sharp === 1 ? "GRADUAL" : "SHARP"}`;
        far.textContent = `GALAXY BY ${RATES[rate][0].toUpperCase()}: ${j.galaxy.toFixed(1)} Mpc`;
        text.innerHTML = `<b style="font-size:17px;color:#ffd278">Spacetime dimensions for gravity: ${r.dims}${r.dims === 4 ? " (ours)" : ""}</b><br>` +
            `Light stays in ours, so the galaxy is still ${j.galaxy.toFixed(1)} Mpc away. In your universe its ripple ${j.sounds / j.galaxy < 1.005 ? "arrives at full strength" : `arrives ${(j.sounds / j.galaxy).toPrecision(3)} times weaker`}, so it sounds like it came from <b>${Math.round(j.sounds).toLocaleString("en-US")} Mpc</b>. Ours sounded like ${HEARD} (+${HEARD_UP} / −${HEARD_DOWN}) Mpc.<br>` +
            `<b style="color:${j.passes ? "#8dffc8" : "#ff7a66"}">${j.passes ? "PASSES" : "FAILS"}: ${Math.abs(j.sigmas).toFixed(1)} error bars from what was heard (the pass line, 2, is our choice).</b><br>` +
            `<span style="font-size:11px;opacity:0.7">Model: Pardo et al. 2018, JCAP 07, 048. It covers large extra dimensions, not the curled-up ones of string theory, and assumes only the ripple's strength changes. Where leaking starts is unknown: put it far enough out and any number of dimensions passes. The paper's full statistics give 4.02 (+0.07 / −0.10) when leaking is everywhere; this two-error-bar test is rougher. Ripple distance: Abbott et al. 2017, Nature 551, 85. The picture is drawn and the wobble hugely exaggerated.</span>`;
    };
    const star = (i) => [(i * 367 + i * i * 29) % 960, (i * 211 + i * i * 17) % 420];
    const paint = (now) => {
        const g = c.getContext("2d"), t = Math.max(0, now - began) / 1000, r = rule(), j = judge(r, rate), kept = j.galaxy / j.sounds;
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, 960, 420);
        const say = (s, x, y, colour, size = 16) => { g.fillStyle = colour; g.font = `${size}px system-ui,sans-serif`; g.fillText(s, x, y); };
        const dot = (x, y, rad, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, rad, 0, 2 * Math.PI); g.fill(); };
        if (t < 5) {
            // the crossing: the band is our space, everything above and below it is the extra direction
            const front = j.galaxy * t / 5, x = 90 + 780 * t / 5, here = 1 / weaker(front, r);
            g.fillStyle = "#0a1626";
            g.fillRect(0, 150, 960, 120);
            for (let i = 0; i < 260; i++) {
                const born = (i + 0.5) / 260, lost = 1 - 1 / weaker(j.galaxy * born, r), age = t - born * 5;
                if (age > 0 && ((i * 97) % 260) / 260 < lost) {
                    const side = i % 2 ? 1 : -1, y = 210 + side * (40 + ((i * 53) % 40) + age * 45);
                    dot(90 + 780 * born, y, 2, "#c792ff");
                }
            }
            dot(90, 210, 9, "#fff");
            dot(870, 210, 12, "#4f9dff");
            g.strokeStyle = "#7fdbca";
            g.globalAlpha = Math.max(0.06, here);
            g.lineWidth = 1 + 7 * here;
            for (let k = 0; k < 3; k++) {
                g.beginPath();
                g.arc(90, 210, Math.max(1, x - 90 - k * 22), -Math.min(1.2, 55 / Math.max(1, x - 90)), Math.min(1.2, 55 / Math.max(1, x - 90)));
                g.stroke();
            }
            g.globalAlpha = 1;
            say("two dead stars collide", 30, 290, "#aab8c8");
            say("you, on Earth", 830, 290, "#aab8c8");
            say("our space", 20, 172, "#7d909e", 13);
            say("extra direction", 20, 30, "#c792ff", 13);
            say(`${front.toFixed(0)} Mpc travelled · ripple keeps ${(here * 100).toPrecision(3)}% of its usual strength`, 270, 400, "#e8f1ff", 18);
        }
        else {
            const u = t - 5, fade = Math.max(0, 1 - u / 7), sx = 480, sy = 170;
            for (let i = 0; i < 420; i++) {
                let [x, y] = star(i);
                const dx = x - sx, dy = y - sy, rad = Math.hypot(dx, dy) || 1, q = Math.exp(-(((rad - u * 160) / 90) ** 2)) * 30 * kept * Math.sin(rad / 16 - u * 12);
                x += dx / rad * q;
                y += dy / rad * q;
                dot(x, y, i % 9 ? 1 : 2, "#b9cbe0");
            }
            say(fade > 0 ? "Space is shaking." : "The ripple has passed.", 30, 40, "#e8f1ff", 20);
            say(`felt at ${(kept * 100).toPrecision(3)}% of the usual strength`, 30, 66, "#c792ff");
            // the ruler: how far away the ripple sounds, on a stretching scale
            const at = (d) => 60 + 840 * Math.min(1, Math.max(0, Math.log(d / 20) / Math.log(20)));
            g.fillStyle = "#02040a";
            g.fillRect(0, 320, 960, 100);
            g.fillStyle = "#2c5a3f";
            g.fillRect(at(HEARD - HEARD_DOWN), 345, at(HEARD + HEARD_UP) - at(HEARD - HEARD_DOWN), 30);
            g.fillStyle = "#8dffc8";
            g.fillRect(at(HEARD) - 1, 340, 3, 40);
            g.fillStyle = "#57707f";
            g.fillRect(60, 359, 840, 2);
            for (const d of [20, 40, 100, 200, 400]) {
                g.fillRect(at(d), 355, 1, 10);
                say(`${d}`, at(d) - 8, 398, "#7d909e", 12);
            }
            say("Mpc", 915, 398, "#7d909e", 12);
            g.fillStyle = "#ffd278";
            g.fillRect(at(j.sounds - j.err), 352, at(j.sounds + j.err) - at(j.sounds - j.err), 4);
            dot(at(j.sounds), 354, 8, "#ffd278");
            say(j.sounds > 400 ? "your ripple: off this scale →" : "your ripple sounds this far", Math.min(720, Math.max(10, at(j.sounds) - 80)), 334, "#ffd278", 13);
            say("what we heard", Math.max(10, at(HEARD) - 50), 414, "#8dffc8", 13);
        }
        frame = requestAnimationFrame(paint);
    };
    const close = () => { cancelAnimationFrame(frame); root.remove(); gone(); };
    root.append(c, bar, text);
    parent.append(root);
    label();
    frame = requestAnimationFrame(paint);
    return close;
}
