import { approach, talk, settle, paintContact } from "./contact.js";
/** limb joints, as offsets from the mind: they must not lie in one 3D plane, or depth cannot be solved */
const JOINTS = [[70, 0, 50], [-35, 60, 100], [-35, -60, 150], [0, 0, 210]];
const BITE = 100, ECHO = 240, K = 0.5;
const span = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const joints = (m) => JOINTS.map(([x, y, w]) => [m.x + x, m.y + y, m.flat ? 0 : w]);
const fresh = (d) => ({ v: [0, 0, 0], next: d.t + 9, locked: false, seen: [], right: 0, wrong: 0, unseen: 0, bitten: 0, limb: false, wait: d.t + 6 });
/** four ranges from four joints give one place: subtracting the spheres leaves three straight equations */
function locate(n, r) {
    const sq = (p) => p[0] * p[0] + p[1] * p[1] + p[2] * p[2];
    const A = [1, 2, 3].map((i) => n[i].map((v, j) => 2 * (v - n[0][j])));
    const b = [1, 2, 3].map((i) => sq(n[i]) - sq(n[0]) - r[i] ** 2 + r[0] ** 2);
    const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D = det(A);
    return Math.abs(D) < 1 ? undefined : [0, 1, 2].map((c) => det(A.map((row, i) => row.map((v, j) => (j === c ? b[i] : v)))) / D);
}
/** fit a straight course to what it has felt, and run it forward to where w is nothing */
function foretell(f, t) {
    const s = f.seen, n = s.length;
    if (n < 5)
        return;
    const mean = (i) => s.reduce((a, q) => a + q[i], 0) / n, T = mean(0);
    const slope = (i) => s.reduce((a, q) => a + (q[0] - T) * (q[i] - mean(i)), 0) / s.reduce((a, q) => a + (q[0] - T) ** 2, 0);
    const vw = slope(3);
    if (vw > -2)
        return;
    const when = T - mean(3) / vw;
    if (when > t - 0.5)
        f.guess = { x: mean(1) + slope(1) * (when - T), y: mean(2) + slope(2) * (when - T), when };
}
/** if it expects the breach close by and soon, it gets out of the way */
export function flee(d, m) {
    const g = d.far?.guess;
    if (!g || !d.far.at || g.when - d.t > 4 || Math.hypot(m.x - g.x, m.y - g.y) > BITE + 40)
        return false;
    const safe = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [g.x + 175 * Math.cos(i * 0.785), g.y + 175 * Math.sin(i * 0.785)])
        .filter(([x, y]) => x > 15 && x < 885 && y > 15 && y < 585).sort((a, b) => span(a, [m.x, m.y]) - span(b, [m.x, m.y]))[0];
    const r = span(safe, [m.x, m.y]), go = Math.min(38, r);
    if (r > 0) {
        m.x += ((safe[0] - m.x) / r) * go;
        m.y += ((safe[1] - m.y) / r) * go;
    }
    m.aim = 0;
    m.done = 0;
    m.since = d.t;
    return true;
}
function snap(d, f, why) {
    if (!f.limb)
        return;
    f.limb = false;
    f.wait = d.t + (why === "broke" ? 5 : 0);
    for (const q of d.motes)
        if (q[2] === 2)
            q.length = 2;
}
export function visit(d, m, dt) {
    const f = (d.far ??= fresh(d));
    // grow: four motes of matter and some of its own energy
    if (!f.limb && d.t >= f.wait && m.e >= 5) {
        for (const q of d.motes)
            if (q[2] === 2)
                q.length = 2;
        const free = d.motes.filter((q) => !q[2]).slice(0, 4);
        if (free.length === 4) {
            for (const q of free)
                q[2] = 2;
            const c = 1.5;
            m.e -= c;
            d.pool += c;
            f.limb = true;
        }
    }
    if (d.contact && !f.at && d.t >= f.next)
        approach(d, f);
    else if (!f.at && d.t >= f.next) { // it comes from somewhere the slice has never held, drawn by the mind
        d.seed = (d.seed * 48271) % 2147483647;
        f.at = [80 + (d.seed % 740), 80 + ((d.seed >> 8) % 440), 240];
        f.v = [(m.x - f.at[0]) / 13 + ((d.seed >> 4) % 21) - 10, (m.y - f.at[1]) / 13 + ((d.seed >> 12) % 21) - 10, -240 / 13];
        f.locked = false;
        f.seen = [];
        f.guess = undefined;
    }
    const a = f.at;
    if (a) {
        if (!f.locked && a[2] <= 70) {
            f.locked = true;
            const left = a[2] / -f.v[2];
            f.v = [(m.x - a[0]) / left, (m.y - a[1]) / left, f.v[2]];
            f.seen = [];
        } // it turns, once
        if (d.contact)
            talk(d, f);
        for (let i = 0; i < 3; i++)
            a[i] += f.v[i] * dt;
        if (f.limb) {
            const n = joints(m);
            if (n.some((p) => p[2] > 0 && span(p, a) < 30))
                snap(d, f, "broke");
            else if (!m.flat) { // only matter that is itself out there can touch it
                const r = n.map((p, i) => span(p, a) + ((Math.round(d.t * 4) * (i + 3) * 7919) % 9 - 4) * 0.4);
                const p = locate(n, r);
                if (p) {
                    f.seen.push([d.t, ...p]);
                    if (f.seen.length > 24)
                        f.seen.shift();
                    foretell(f, d.t);
                }
            }
        }
        if (a[2] <= 0) {
            for (const b of [...d.laws, m])
                if (Math.hypot(b.x - a[0], b.y - a[1]) < BITE) {
                    const t = Math.min(6, b.e);
                    b.e -= t;
                    d.pool += t;
                    if (b === m) {
                        f.bitten++;
                        snap(d, f, "broke");
                    }
                }
            f.echo = { x: a[0], y: a[1], at: d.t, heard: false };
            f.at = undefined;
            f.next = d.t + (d.contact ? 4 : 7);
            if (d.contact)
                settle(d, m);
        }
    }
    const e = f.echo;
    if (e && !e.heard && (d.t - e.at) * ECHO >= Math.hypot(m.x - e.x, m.y - e.y)) { // the only way it learns the answer
        e.heard = true;
        if (!f.guess)
            f.unseen++;
        else {
            e.ok = Math.hypot(f.guess.x - e.x, f.guess.y - e.y) < 45;
            if (e.ok)
                f.right++;
            else
                f.wrong++;
        }
    }
    if (e?.heard && d.t - e.at > 6) {
        f.echo = undefined;
        if (!f.at)
            f.guess = undefined;
    }
    if (f.limb)
        joints(m).forEach((p, i) => { const q = d.motes.filter((o) => o[2] === 2)[i]; if (q) {
            q[0] = p[0] + K * p[2];
            q[1] = p[1] - K * p[2];
        } });
}
export function paintFar(g, d, m) {
    const f = d.far;
    if (!f)
        return;
    const on = (p) => [p[0] + K * p[2], p[1] - K * p[2]];
    const ring = (x, y, r, c) => { g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
    const text = (t, x, y, c) => { g.fillStyle = c; g.font = "13px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(t, Math.max(190, Math.min(710, x)), Math.max(14, y)); };
    const n = joints(m).map(on);
    if (f.limb) {
        g.strokeStyle = "#b78cff";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(m.x, m.y);
        for (const p of n)
            g.lineTo(...p);
        g.stroke();
        g.lineWidth = 1.5;
        for (const p of n)
            ring(...p, 6, "#e4d4ff");
        text("limb in the 4th direction", n[3][0], n[3][1] - 12, "#b78cff");
    }
    if (f.at) {
        const p = on(f.at), glow = 1 - f.at[2] / 260;
        if (f.limb && !m.flat) {
            g.strokeStyle = "rgba(183,140,255,0.35)";
            for (const q of n) {
                g.beginPath();
                g.moveTo(...q);
                g.lineTo(...p);
                g.stroke();
            }
        }
        g.setLineDash([2, 5]);
        g.strokeStyle = "rgba(255,90,200,0.5)";
        g.beginPath();
        g.moveTo(f.at[0], f.at[1]);
        g.lineTo(...p);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = `rgba(255,90,200,${0.2 + 0.6 * glow})`;
        g.beginPath();
        g.arc(...p, 10 + 14 * glow, 0, 7);
        g.fill();
        text(`out of the slice: ${f.at[2].toFixed(0)} deep`, p[0], p[1] + 38, "#ff8ad8");
    }
    if (f.guess && f.at) {
        g.setLineDash([6, 6]);
        g.lineWidth = 2.5;
        ring(f.guess.x, f.guess.y, BITE, "#ff5c7a");
        g.setLineDash([]);
        g.lineWidth = 1.5;
        text(`it breaks through HERE in ${Math.max(0, f.guess.when - d.t).toFixed(0)}s`, f.guess.x, f.guess.y - BITE - 6, "#ff5c7a");
    }
    const e = f.echo;
    if (e) {
        g.lineWidth = 3;
        ring(e.x, e.y, (d.t - e.at) * ECHO, "rgba(255,90,200,0.5)");
        ring(e.x, e.y, 12, "#fff");
        g.lineWidth = 1.5;
        text(!e.heard ? "breach" : e.ok === undefined ? "it came unseen" : e.ok ? "\u2713 right where it said" : "\u2717 not where it said", e.x, e.y + 30, e.ok ? "#5dffb0" : "#ff8ad8");
    }
    paintContact(g, d, m, n.map((p) => p));
    text(`FOURTH LIMB \u00b7 foretold ${f.right} \u00b7 missed ${f.wrong} \u00b7 unseen ${f.unseen} \u00b7 bitten ${f.bitten}`, 450, 565, "#b78cff");
}
