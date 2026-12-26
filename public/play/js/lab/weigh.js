// HOW STRONG: lenses whose mass and distance were found without using the bending of light.
import { THEIR_LAWS } from "./wormhole.js";
/** 4 G Msun / (c^2 au), in milliarcseconds */
export const KAPPA = 4 * 1.32712440018e20 / (299792458 ** 2 * 149597870700) * 180 / Math.PI * 3.6e6;
export const LENSES = [
    {
        // McGill et al. 2023, MNRAS 520, 259 (arXiv 2206.01814), correlated-noise model; mass from atmosphere radius + white dwarf theory
        name: "LAWD 37, a dead star", how: "mass from its light and matter theory; distance by Gaia",
        ring: 31.4, ringErr: 2.2, mass: 0.57, massErr: 0.01, px: 215.675 - 0.12, pxErr: 0.11,
    },
    {
        // ring: Dong et al. 2019, ApJ 871, 70. Mass and distance: Fukui et al. 2019 (arXiv 1909.11802), Table 4 "Lens Flux" only; source 800 +/- 130 pc
        name: "Kojima's star, 2017", how: "mass from its brightness; distances from starlight",
        ring: 1.883, ringErr: 0.014, mass: 0.59, massErr: 0.051,
        px: 1000 / 507 - 1000 / 800, pxErr: Math.hypot(1000 * 74 / 507 ** 2, 1000 * 130 / 800 ** 2),
    },
];
export function ringFor(l, k) { return Math.sqrt(k * KAPPA * l.mass * l.px); }
/** how many error bars the measured ring is from the rule's ring */
export function sigmas(l, k) {
    const p = ringFor(l, k), e = p / 2 * Math.hypot(l.massErr / l.mass, l.pxErr / l.px);
    return Math.abs(l.ring - p) / Math.hypot(l.ringErr, e);
}
export const passes = (l, k) => sigmas(l, k) < 2;
/** true when the lens would also have rejected half and double our bending */
export const decides = (l) => !passes(l, 0.5) && !passes(l, 2);
export function lensVerdict(l, k) {
    if (!passes(l, k))
        return `FAILS: ${sigmas(l, k).toFixed(1)} error bars off`;
    return decides(l) ? `PASSES: ${sigmas(l, k).toFixed(1)} error bars off` : "FITS, but so do half and double";
}
export function openWeigh() {
    const el = document.createElement("div"), intro = document.createElement("div"), row = document.createElement("div"), foot = document.createElement("div");
    intro.innerHTML = `<b style="font-size:17px;color:#ffd278">HOW STRONGLY DOES GRAVITY BEND LIGHT?</b><br>Two real stars weighed <i>without</i> using bent light. Each rule then says how big the ring must be. <b>White band: measured.</b> Coloured circle: your universe (change GRAVITY above).`;
    row.style.cssText = "display:flex;gap:10px;margin-top:8px";
    foot.style.cssText = "font-size:11px;opacity:0.75;margin-top:6px";
    const cells = LENSES.map(() => {
        const cell = document.createElement("div"), c = document.createElement("canvas"), text = document.createElement("div");
        cell.style.cssText = "flex:1;min-width:0";
        c.width = c.height = 260;
        c.style.cssText = "display:block;width:100%;max-width:250px";
        cell.append(c, text);
        row.append(cell);
        return { c, text };
    });
    el.append(intro, row, foot);
    return {
        el,
        draw: (law, dim) => {
            const [name, k] = THEIR_LAWS[law];
            LENSES.forEach((l, i) => {
                const { c, text } = cells[i], g = c.getContext("2d"), px = 112 / Math.max(ringFor(l, 2), l.ring + l.ringErr), colour = passes(l, k) ? (decides(l) ? "#8dffc8" : "#ffd278") : "#ff7a66";
                const circle = (r, style, width, dash = []) => {
                    g.strokeStyle = style;
                    g.lineWidth = width;
                    g.setLineDash(dash);
                    g.beginPath();
                    g.arc(130, 130, r * px, 0, 2 * Math.PI);
                    g.stroke();
                };
                g.fillStyle = "#02060c";
                g.fillRect(0, 0, 260, 260);
                g.fillStyle = "#6f8496";
                for (let s = 0; s < 70; s++)
                    g.fillRect((s * 97 + i * 31) % 260, (s * 57 + s * s * 13) % 260, 1, 1);
                circle(l.ring, "rgba(255,255,255,0.35)", Math.max(3, 2 * l.ringErr * px));
                circle(l.ring, "#fff", 1);
                for (const b of [0.5, 1, 2])
                    circle(ringFor(l, b), "#5d7a8c", 1, [2, 5]);
                circle(ringFor(l, k), colour, 3, [9, 4]);
                g.setLineDash([]);
                g.fillStyle = "#bbb";
                g.beginPath();
                g.arc(130, 130, 4, 0, 2 * Math.PI);
                g.fill();
                g.font = "12px monospace";
                g.fillStyle = "#7d909e";
                g.fillText("dotted: half, ours, double", 6, 252);
                text.innerHTML = `<b>${l.name}</b><br>${l.how}<br>Measured ring ${l.ring} ± ${l.ringErr} mas<br>${name} says ${ringFor(l, k).toFixed(l.ring > 10 ? 1 : 2)} mas<br><b style="color:${colour}">${lensVerdict(l, k)}</b>`;
            });
            foot.textContent = (k === 0.5 ? "HALF is what light would do if it fell like a thrown stone, as Newton's physics suggests. " : "") +
                (dim !== 3 ? `${dim}D is not judged here: its extra-dimensional pull has no known size, so these rings are 3D. ` : "") +
                "A mas is a thousandth of an arcsecond. Rings are to scale within each picture. Passing means within 2 error bars (our choice). The masses assume our physics of matter and orbits, so this tests the pull on light against the pull on matter, not both changed together. LAWD 37's ring was worked out from a far star nudged off its place; the authors' simpler noise model gives 34.2 ± 1.4. McGill et al. 2023; Dong et al. 2019; Fukui et al. 2019.";
        },
    };
}
