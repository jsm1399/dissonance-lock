/** SUN TEST: the extra radar echo time caused by the Sun's gravity (Shapiro delay), in real units.
 *  Gravity acts on a signal like a refractive index n(r) = 1 + 2GM/(c² r); the delay is that index summed along the path.
 *  Left out: bending of the path, the solar corona's plasma delay, orbital motion during the flight. */
import { FONT, text } from "../game/render.js";
const GM = 1.32712440018e20, C = 299792458, AU = 1.495978707e11, RSUN = 6.957e8;
export const PLANETS = [{ name: "Mercury", au: 0.3871 }, { name: "Venus", au: 0.7233 }, { name: "Mars", au: 1.5237 }];
export const CLOSEST = [1, 1.6, 3, 10, 30, 80];
/** Round-trip extra time in microseconds, Earth to a body on the far side of the Sun, passing bR solar radii from its centre. */
export function sunDelay(au, bR) {
    const b = bR * RSUN, leg = (r) => Math.sqrt(r * r - b * b);
    const end = leg(au * AU);
    let s = -leg(AU), sum = 0;
    while (s < end) {
        const ds = Math.min(0.01 * Math.hypot(s, b), end - s), mid = s + ds / 2;
        sum += ds / Math.hypot(mid, b);
        s += ds;
    }
    return (2 * (2 * GM / (C * C * C)) * sum) * 1e6;
}
export function createSunBench() {
    let planet = 2, near = 0, gravity = true, last = "";
    const bench = {
        open: false,
        act(id) {
            const [, k, v] = id.split(":");
            if (k === "close")
                bench.open = false;
            else if (k === "g") {
                last = `gravity ${gravity ? "off" : "on"}`;
                gravity = !gravity;
            }
            else if (k === "p") {
                planet = Number(v);
                last = `target ${PLANETS[planet].name}`;
            }
            else if (k === "b") {
                near = Number(v);
                last = `closest pass ${CLOSEST[near]} Sun radii`;
            }
        },
        draw(c, x, y, w, h) {
            const hits = [], p = PLANETS[planet], bR = CLOSEST[near];
            const us = gravity ? sunDelay(p.au, bR) : 0;
            const bright = "#e8f1ff", soft = "rgba(200,215,235,0.75)", sun = "#ffd278", teal = "#7fdbca";
            c.fillStyle = "#05070b";
            c.fillRect(x, y, w, h);
            c.strokeStyle = "rgba(255,210,120,0.5)";
            c.lineWidth = 1;
            c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            const line = (s, ly, color, size = 11, weight = "400") => { c.font = `${weight} ${size}px ${FONT}`; text(c, s, x + 14, ly, size, color, "left", weight, w - 28); };
            const button = (label, id, bx, by, bw, on = false) => {
                if (on) {
                    c.fillStyle = "rgba(255,210,120,0.22)";
                    c.fillRect(bx, by, bw, 20);
                }
                c.strokeStyle = "rgba(127,219,202,0.6)";
                c.strokeRect(bx + 0.5, by + 0.5, bw - 1, 19);
                text(c, label, bx + bw / 2, by + 11, 10, on ? sun : teal, "center", "700", bw - 6);
                hits.push({ id, x: bx, y: by, w: bw, h: 20 });
            };
            line(gravity ? `The Sun makes this echo arrive ${us.toFixed(0)} µs late.` : "With gravity off, the echo is on time.", y + 20, bright, 16, "700");
            line(gravity ? `Same as the target being ${(us * 1e-6 * C / 2000).toFixed(1)} km farther away.` : "No slowing anywhere on the path: 0 µs.", y + 40, soft);
            if (last)
                line(`You changed: ${last}`, y + 58, sun, 11, "700");
            button("BACK", "sun:close", x + w - 62, y + h - 28, 50);
            let by = y + 72;
            const row = (items) => {
                const bw = Math.min(100, (w - 28) / items.length);
                items.forEach((it, i) => button(it.label, it.id, x + 14 + i * bw, by, bw - 4, it.on));
                by += 26;
            };
            row(PLANETS.map((q, i) => ({ label: q.name, id: `sun:p:${i}`, on: i === planet })));
            row(CLOSEST.map((r, i) => ({ label: `${r} R☉`, id: `sun:b:${i}`, on: i === near })));
            row([{ label: gravity ? "GRAVITY ON" : "GRAVITY OFF", id: "sun:g", on: gravity }]);
            // the path, not to scale: Earth, the Sun, the target behind it
            const my = by + 34, ex = x + 30, tx = x + w - 40, mx = (ex + tx) / 2, dip = 16 + near * 6;
            c.fillStyle = sun;
            c.beginPath();
            c.arc(mx, my, 14, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = gravity ? sun : teal;
            c.beginPath();
            c.moveTo(ex, my - dip);
            c.lineTo(tx, my - dip);
            c.stroke();
            for (const [px, name] of [[ex, "Earth"], [tx, p.name]]) {
                c.fillStyle = bright;
                c.beginPath();
                c.arc(px, my - dip, 4, 0, Math.PI * 2);
                c.fill();
                text(c, name, px, my - dip + 16, 10, soft, "center");
            }
            // delay against closest pass, on a log distance axis
            const gx = x + 40, gw = w - 60, gy = my + 34, gh = Math.max(40, y + h - gy - 90), top = sunDelay(p.au, 1);
            const at = (r) => [gx + (Math.log(r) / Math.log(80)) * gw, gy + gh - ((gravity ? sunDelay(p.au, r) : 0) / top) * gh];
            c.strokeStyle = "rgba(180,200,220,0.35)";
            c.beginPath();
            c.moveTo(gx, gy);
            c.lineTo(gx, gy + gh);
            c.lineTo(gx + gw, gy + gh);
            c.stroke();
            c.strokeStyle = sun;
            c.beginPath();
            for (let i = 0; i <= 32; i++) {
                const [px, py] = at(80 ** (i / 32));
                if (i)
                    c.lineTo(px, py);
                else
                    c.moveTo(px, py);
            }
            c.stroke();
            const [px, py] = at(bR);
            c.fillStyle = bright;
            c.beginPath();
            c.arc(px, py, 4, 0, Math.PI * 2);
            c.fill();
            text(c, `${top.toFixed(0)} µs`, gx + 4, gy - 8, 10, soft, "left");
            text(c, "closest pass: 1 to 80 Sun radii", gx + gw / 2, gy + gh + 12, 10, soft, "center", "400", gw);
            line("Why: gravity slows the signal most where it passes near the Sun.", y + h - 62, soft);
            line("Measured: Viking radio ranging to Mars matched this effect to 0.1% (1979).", y + h - 46, teal);
            line("Computed here from general relativity; corona and bending left out.", y + h - 14, "rgba(180,200,220,0.6)", 9);
            return hits;
        },
    };
    return bench;
}
