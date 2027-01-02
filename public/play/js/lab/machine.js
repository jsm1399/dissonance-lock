const EAR = [700, 250], VOICE = [250, 350], LINKS = 11;
const dist = (x, y, a, b) => Math.hypot(x - a, y - b);
const part = (d, id) => d.laws.find((a) => a.id === id);
/** what it has seen a law do (or laws of that look): the share of tests under these acts that brought any of these */
function share(m, a, look, acts, bits) {
    let yes = 0, all = 1;
    for (const p of acts)
        for (const [o, n] of Object.entries(m.own[`${a.id}:${p}`] ?? m.lore[`${look}:${p}`] ?? {})) {
            all += n;
            if (Number(o) & bits)
                yes += n;
        }
    return yes / all;
}
function cut(d, k, why) {
    if (k.bound)
        k.broke++;
    k.bound = false;
    k.due = 0;
    k.wait = d.t + 6;
    k.say = why;
    k.shown = d.t;
    for (const q of d.motes)
        if (q[2] === 1)
            q.length = 2;
}
/** haul the mind to a law, then the law to its place, paying for every step; true when it is there */
function haul(d, m, a, to) {
    const step = (o, x, y) => {
        const r = dist(o.x, o.y, x, y), go = Math.min(30, r);
        if (r > 0) {
            o.x += ((x - o.x) / r) * go;
            o.y += ((y - o.y) / r) * go;
        }
        return go;
    };
    if (dist(a.x, a.y, to[0], to[1]) < 1)
        return true;
    if (dist(m.x, m.y, a.x, a.y) > 32)
        step(m, a.x, a.y);
    else {
        const c = Math.min(m.e, step(a, to[0], to[1]) * 0.008);
        m.e -= c;
        d.pool += c;
        m.x = a.x;
        m.y = a.y + 25;
        a.sx = a.x;
        a.sy = a.y;
    }
    return false;
}
/** returns true while the machine, not curiosity, has the mind's body */
export function work(d, m, look) {
    const k = (m.mach ??= { ear: 0, voice: 0, bound: false, due: 0, truth: false, sent: -9, news: 0, trials: 0, right: 0, wrong: 0, silent: 0, doubt: 0, broke: 0, wait: d.t + 18, bad: {}, say: "", shown: -99 });
    const gone = (id) => !!id && !part(d, id);
    if (gone(k.ear) || gone(k.voice)) {
        if (gone(k.ear))
            k.ear = 0;
        if (gone(k.voice))
            k.voice = 0;
        cut(d, k, "a part starved: the machine is broken");
    }
    let ear = part(d, k.ear), voice = part(d, k.voice);
    const split = [ear, voice].find((a) => a && a.e >= 17);
    if (split && k.bound)
        cut(d, k, "a part swelled to divide and tore the bond");
    if (d.t < k.wait || m.e < 4)
        return false;
    if (!ear || !voice) {
        const free = d.laws.filter((a) => a.id !== k.ear && a.id !== k.voice && a.e > 3 && a.e < 14);
        const best = (score) => free.sort((a, b) => score(b) - score(a) - (k.bad[b.id] ?? 0) + (k.bad[a.id] ?? 0) || b.e - a.e)[0]?.id ?? 0;
        if (!ear)
            k.ear = best((a) => share(m, a, look(a), [1, 2, 3], 7) - share(m, a, look(a), [0], 7));
        else
            k.voice = best((a) => share(m, a, look(a), [0, 1, 2, 3, 4], 3));
        ear = part(d, k.ear);
        voice = part(d, k.voice);
        if (!ear || !voice)
            return false;
    }
    if (!k.bound) {
        m.aim = 0;
        m.done = 0;
        if (!haul(d, m, ear, EAR) || !haul(d, m, voice, VOICE))
            return true;
        const free = d.motes.filter((q) => !q[2]).slice(0, LINKS);
        if (free.length < LINKS)
            return false; // not enough matter yet
        for (const q of free)
            q[2] = 1;
        k.bound = true;
        k.silent = 0;
        k.doubt = 0;
        k.say = "bonded: one body";
        k.shown = d.t;
    }
    // the body holds its shape, and nothing passes through it
    [ear.x, ear.y] = EAR;
    [voice.x, voice.y] = VOICE;
    const links = d.motes.filter((q) => q[2] === 1), dx = EAR[0] - VOICE[0], dy = EAR[1] - VOICE[1];
    links.forEach((q, i) => { const s = (i + 1) / (LINKS + 1); q[0] = VOICE[0] + dx * s; q[1] = VOICE[1] + dy * s; });
    for (const a of d.laws)
        if (a !== ear && a !== voice) {
            const s = Math.max(0, Math.min(1, ((a.x - VOICE[0]) * dx + (a.y - VOICE[1]) * dy) / (dx * dx + dy * dy)));
            const px = VOICE[0] + dx * s, py = VOICE[1] + dy * s, r = dist(a.x, a.y, px, py);
            if (r < 16) {
                a.x = px + (r ? ((a.x - px) / r) * 16 : 0);
                a.y = py + (r ? ((a.y - py) / r) * 16 : 16);
            }
            if (a.land === d.t && links.some((q) => dist(a.sx, a.sy, q[0], q[1]) < 6)) {
                cut(d, k, "a thrown stone cut the bond");
                return false;
            }
        }
    if (!k.due && d.t - Math.max(k.sent, k.shown) > 30) {
        k.bad[k.ear] = (k.bad[k.ear] ?? 0) + 1;
        k.ear = 0;
        cut(d, k, "a deaf ear: nothing ever comes through");
        return false;
    }
    if (k.due && d.t >= k.due) { // the signal arrives and the voice does whatever is in its nature
        k.due = 0;
        const heard = (voice.lit > d.t || voice.ring === d.t) && dist(m.x, m.y, voice.x, voice.y) < 105;
        if (heard) {
            if (k.truth) {
                k.right++;
                k.news = d.laws.filter((a) => a !== ear && a !== voice).sort((a, b) => dist(a.x, a.y, ...EAR) - dist(b.x, b.y, ...EAR))[0]?.id ?? 0;
            }
            else
                k.wrong++;
            k.say = k.truth ? "it heard of something out there, and it was true" : "the machine cried out, but nothing had happened";
            k.shown = d.t;
            if (k.news) {
                m.aim = k.news;
                m.probe = 0;
                m.done = 0;
                m.since = d.t;
                m.look = look(part(d, k.news));
                k.trials = m.trials;
            }
            k.doubt = Math.max(0, k.doubt + (k.truth ? -1 : 1));
            if (k.doubt >= 2) {
                k.bad[k.ear] = (k.bad[k.ear] ?? 0) + 1;
                k.ear = 0;
                cut(d, k, "false ear: it takes the machine apart");
                k.wait = d.t + 6;
                return false;
            }
        }
    }
    if (k.news) {
        if (m.trials === k.trials && part(d, k.news))
            return false;
        k.news = 0;
    }
    // it waits beside the voice, living on what passes
    const food = m.e < 15 ? d.motes.find((q) => !q[2] && dist(q[0], q[1], ...VOICE) < 90) : undefined, to = food ?? [VOICE[0], VOICE[1] + 45];
    const r = dist(m.x, m.y, to[0], to[1]);
    m.aim = 0;
    m.done = 0;
    m.since = d.t;
    if (r > 0) {
        m.x += ((to[0] - m.x) / r) * Math.min(30, r);
        m.y += ((to[1] - m.y) / r) * Math.min(30, r);
    }
    return true;
}
/** the ear fired. Truth is whether anything else really acted within its reach; the world judges it. */
export function conduct(d, id, speak) {
    const k = d.mind?.mach;
    if (!k?.bound)
        return;
    if (id !== k.ear || k.due || d.t - k.sent < 3)
        return;
    const ear = part(d, id), near = (x, y) => dist(x, y, ear.x, ear.y) < 115;
    k.truth = d.laws.some((a) => a !== ear && a.id !== k.voice && ((a.lit > d.t && near(a.x, a.y)) || (d.t - a.ring < 1.2 && near(a.x, a.y)) || (d.t - a.land < 0.5 && near(a.sx, a.sy))));
    k.sent = d.t;
    k.due = d.t + 1.5;
    queue.set(d, () => { const v = part(d, k.voice); if (v) {
        speak(v);
        if (!(v.lit > d.t || v.ring === d.t) && ++k.silent >= 2) {
            k.bad[k.voice] = (k.bad[k.voice] ?? 0) + 1;
            k.voice = 0;
            cut(d, k, "a mute voice: the signal dies there");
            k.wait = d.t + 6;
        }
    } });
}
const queue = new WeakMap();
export function arrive(d) {
    const k = d.mind?.mach;
    if (k?.due && d.t >= k.due) {
        queue.get(d)?.();
        queue.delete(d);
    }
}
export function paintMachine(g, d, m) {
    const k = m.mach;
    g.setLineDash([2, 7]);
    g.strokeStyle = "rgba(60,242,255,0.3)";
    g.beginPath();
    g.arc(m.x, m.y, 110, 0, 7);
    g.stroke();
    g.setLineDash([]);
    if (!k)
        return;
    const text = (t, x, y, c) => { g.fillStyle = c; g.font = "13px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(t, x, y); };
    if (k.bound) {
        g.strokeStyle = "#ffd76a";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(...VOICE);
        g.lineTo(...EAR);
        g.stroke();
        g.lineWidth = 1.5;
        if (k.due) {
            const s = Math.max(0, Math.min(1, (k.due - d.t) / 1.5));
            g.fillStyle = "#fff";
            g.beginPath();
            g.arc(VOICE[0] + (EAR[0] - VOICE[0]) * s, VOICE[1] + (EAR[1] - VOICE[1]) * s, 7, 0, 7);
            g.fill();
        }
    }
    for (const [id, name] of [[k.ear, "ear"], [k.voice, "voice"]]) {
        const a = part(d, id);
        if (a) {
            g.strokeStyle = "#ffd76a";
            g.strokeRect(a.x - 20, a.y - 20, 40, 40);
            text(name, a.x, a.y - 26, "#ffd76a");
        }
    }
    const status = d.t - k.shown < 5 ? k.say : k.bound ? "listening far beyond its senses" : k.ear && k.voice ? "it is moving living laws into place" : "it is still learning what laws do";
    text(`MACHINE: ${status} \u00b7 true ${k.right} \u00b7 false ${k.wrong} \u00b7 broke ${k.broke}`, 450, 585, "#ffd76a");
}
