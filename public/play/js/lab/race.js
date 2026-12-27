// THE RACE: change how fast gravity travels, then stand at Earth while GW170817 and GRB 170817A arrive.
// Numbers: Abbott et al. 2017, ApJL 848, L13 (arXiv 1710.05834), section 4.1.
const MPC = 3.0856775814913673e22, YEAR = 3.15576e7;
/** light travel time over 26 Mpc, the paper's cautious (near) distance, seconds */
export const TRAVEL = 26 * MPC / 299792458;
export const GAP = 1.74, GAP_ERR = 0.05;
/** the paper's cautious window for how long after the collision the flash left, seconds */
export const LEFT_MAX = 10;
/** d: (gravity speed - light speed) / light speed */
export const SPEEDS = [
    ["HALF OF LIGHT", -0.5], ["1 PART IN A MILLION SLOWER", -1e-6], ["1 PART IN 10¹⁴ SLOWER", -1e-14],
    ["1 PART IN 10¹⁵ SLOWER", -1e-15], ["EXACTLY LIGHT SPEED (OURS)", 0], ["5 PARTS IN 10¹⁶ FASTER", 5e-16],
    ["2 PARTS IN 10¹⁵ FASTER", 2e-15], ["1 PART IN A MILLION FASTER", 1e-6], ["TWICE LIGHT", 1],
];
export const DEPARTS = [0, 1.74, 10];
/** seconds by which light trails gravity if both left together */
export const lead = (d) => TRAVEL * d / (1 + d);
/** flash arrival minus ripple arrival, seconds; negative means the flash is first */
export const gapFor = (d, left) => left + lead(d);
/** when the flash must have left, after the collision, to give the measured gap */
export const needed = (d) => GAP - lead(d);
export const passes = (d) => needed(d) >= -GAP_ERR && needed(d) <= LEFT_MAX + GAP_ERR;
export function span(s) {
    const a = Math.abs(s);
    if (a < 120)
        return `${a.toFixed(2)} seconds`;
    if (a < 7200)
        return `${(a / 60).toFixed(1)} minutes`;
    if (a < YEAR)
        return `${(a / 86400).toFixed(1)} days`;
    if (a < 1e6 * YEAR)
        return `${Math.round(a / YEAR).toLocaleString("en-US")} years`;
    return `${(a / YEAR / 1e6).toFixed(0)} million years`;
}
export function verdict(d) {
    const n = needed(d);
    if (passes(d))
        return `PASSES: a flash leaving ${span(Math.max(0, n))} after the collision gives the measured gap.`;
    return n < 0 ? `FAILS: the flash would have had to leave ${span(n)} BEFORE the collision.`
        : `FAILS: the flash would have had to wait ${span(n)}. The paper allows 10 seconds.`;
}
export function openRace(parent, gone, from = 4) {
    const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
    root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px;overflow:auto";
    c.width = 960;
    c.height = 420;
    c.style.cssText = "width:min(960px,100%,150vh);border:1px solid #24405a";
    bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center";
    text.style.cssText = "max-width:960px;line-height:1.45;text-align:center";
    let speed = from, left = 1, began = performance.now(), frame = 0;
    const button = (run) => {
        const b = document.createElement("button");
        b.style.cssText = "font:13px system-ui,sans-serif;padding:7px 12px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
        b.onclick = () => { run(); began = performance.now(); label(); };
        bar.append(b);
        return b;
    };
    const faster = button(() => { speed = Math.min(SPEEDS.length - 1, speed + 1); }), slower = button(() => { speed = Math.max(0, speed - 1); });
    const sent = button(() => { left = (left + 1) % DEPARTS.length; });
    button(() => { }).textContent = "RACE AGAIN";
    button(() => close()).textContent = "CLOSE (Esc)";
    const label = () => {
        const [name, d] = SPEEDS[speed], g = gapFor(d, DEPARTS[left]);
        faster.textContent = "GRAVITY FASTER";
        slower.textContent = "GRAVITY SLOWER";
        sent.textContent = `FLASH LEFT: +${DEPARTS[left]} s`;
        text.innerHTML = `<b style="font-size:17px;color:#ffd278">Gravity: ${name}</b><br>In your universe, with the flash leaving ${DEPARTS[left]} s after the collision, ${Math.abs(g) < 0.005 ? "<b>both arrive together</b>" : `the ${g < 0 ? "flash" : "ripple"} arrives first, by <b>${span(g)}</b>`}. We measured the ripple first, by ${GAP} ± ${GAP_ERR} s.<br><b style="color:${passes(d) ? "#8dffc8" : "#ff7a66"}">${verdict(d)}</b><br><span style="font-size:11px;opacity:0.7">Nobody measured when the flash left, so the verdict allows any time from 0 to 10 s after the collision, at 26 Mpc (85 million light years, the cautious distance). This reproduces the paper's limits of −3×10⁻¹⁵ to +7×10⁻¹⁶. Exotic burst models allow longer waits and looser limits. Real collision, 17 August 2017: Abbott et al., ApJL 848, L13. The sky picture is drawn, not photographed, and the ripple's wobble is hugely exaggerated.</span>`;
    };
    const star = (i) => [(i * 367 + i * i * 29) % 960, (i * 211 + i * i * 17) % 420];
    const paint = (now) => {
        const g = c.getContext("2d"), t = Math.max(0, now - began) / 1000, d = SPEEDS[speed][1], gap = gapFor(d, DEPARTS[left]);
        g.fillStyle = "#02040a";
        g.fillRect(0, 0, 960, 420);
        const say = (s, x, y, colour, size = 16) => { g.fillStyle = colour; g.font = `${size}px system-ui,sans-serif`; g.fillText(s, x, y); };
        const dot = (x, y, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
        if (t < 5) {
            // the crossing: travel times are drawn to scale, so a part in 10^15 is invisible here
            const tg = TRAVEL / (1 + d), tf = TRAVEL + DEPARTS[left], clock = Math.max(tg, tf) * t / 5;
            for (let i = 0; i < 160; i++) {
                const [x, y] = star(i);
                dot(x, y, 1, "#3d5266");
            }
            const xg = 90 + 780 * Math.min(1, clock / tg), xf = 90 + 780 * Math.min(1, Math.max(0, clock - DEPARTS[left]) / TRAVEL);
            dot(90, 210, 9, "#fff");
            dot(870, 210, 12, "#4f9dff");
            g.strokeStyle = "#7fdbca";
            for (let k = 0; k < 4; k++) {
                g.globalAlpha = 1 - k / 4;
                g.lineWidth = 3;
                g.beginPath();
                g.arc(90, 210, Math.max(1, xg - 90 - k * 22), -0.3, 0.3);
                g.stroke();
            }
            g.globalAlpha = 1;
            dot(xf, 210, 7, "#ffd278");
            dot(xf, 210, 3, "#fff");
            say("two dead stars collide", 40, 260, "#aab8c8");
            say("you, on Earth", 820, 260, "#aab8c8");
            say("ripple in space", 40, 40, "#7fdbca");
            say("flash of gamma rays", 40, 64, "#ffd278");
            say(`${span(clock)} after the collision`, 380, 400, "#e8f1ff", 18);
        }
        else {
            // arrival, seen from Earth, in real seconds when the gap is short enough to sit through
            const real = Math.abs(gap) <= 15, hold = real ? Math.abs(gap) : 4, u = t - 5 - 1.5;
            const atRipple = gap >= 0 ? 0 : hold, atFlash = gap >= 0 ? hold : 0, w = u - atRipple, f = u - atFlash, sx = 480, sy = 180;
            for (let i = 0; i < 420; i++) {
                let [x, y] = star(i);
                if (w > 0 && w < 6) {
                    const dx = x - sx, dy = y - sy, r = Math.hypot(dx, dy) || 1, q = Math.exp(-(((r - w * 190) / 90) ** 2)) * 26 * Math.sin(r / 16 - w * 12);
                    x += dx / r * q;
                    y += dy / r * q;
                }
                dot(x, y, i % 9 ? 1 : 2, "#b9cbe0");
            }
            dot(sx, sy, 2, "#c9a27a");
            if (f > 0) {
                const k = Math.exp(-f / 0.8);
                g.globalAlpha = k;
                dot(sx, sy, 20 + 120 * k, "#ffd278");
                g.globalAlpha = 1;
                dot(sx, sy, 3 + 9 * k, "#fff");
            }
            const clock = u < 0 ? 0 : real ? Math.min(u, hold) : u >= hold ? Math.abs(gap) : 0;
            say(u < 0 ? "Watch the sky." : w >= 0 && f < 0 ? "Space just shook. No light yet." : f >= 0 && w < 0 ? "A flash. Space is still quiet." : "Both have arrived.", 30, 40, "#e8f1ff", 20);
            say(!real && u >= 0 && u < hold ? `waiting ${span(gap)}, skipped forward…` : `clock since first arrival: ${span(clock)}`, 30, 400, "#ffd278", 18);
            if (real)
                say("real time", 870, 400, "#7d909e", 13);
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
