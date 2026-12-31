export const HABITS = { home: "keep to one place", here: "stay where you last were", back: "go back and forth", march: "move in a line" };
const CLOSE = 80, KEEP = 8;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const theories = {
    home: (s) => ({ x: s.reduce((n, a) => n + a.x, 0) / s.length, y: s.reduce((n, a) => n + a.y, 0) / s.length }),
    here: (s) => s[s.length - 1],
    back: (s) => s[s.length - 2],
    march: (s) => ({ x: 2 * s[s.length - 1].x - s[s.length - 2].x, y: 2 * s[s.length - 1].y - s[s.length - 2].y }),
};
/** the theory that would have erred least on what this mind saw, if any errs little enough to act on */
export function read(saw) {
    if (saw.length < 3)
        return null;
    let best = "home", least = Infinity;
    for (const h of Object.keys(theories)) {
        let sum = 0;
        for (let i = 2; i < saw.length; i++)
            sum += dist(theories[h](saw.slice(0, i)), saw[i]);
        const err = sum / (saw.length - 2);
        if (err < least) {
            least = err;
            best = h;
        }
    }
    return least > 130 ? null : { habit: best, at: theories[best](saw) };
}
/** your act throws light: it travels, and walls stop it, like any other signal */
export function deed(w, x, y) {
    w.pulses.push({ x, y, t0: w.t, r: 0, yours: true, heard: [], act: true });
}
/** a mind learns of one deed, by sight, voice or another's word; false if it knew already */
export function notice(w, m, a, say) {
    const k = (m.know ??= { saw: [] });
    if (k.saw.some((o) => Math.abs(o.t - a.t) < 12 && dist(o, a) < 60))
        return false;
    if (k.saw.length >= KEEP && a.t < k.saw[0].t)
        return false;
    const g = k.guess;
    if (g && a.t > g.made) {
        const ok = dist(g, a) <= CLOSE;
        if (ok)
            k.hit = (k.hit ?? 0) + 1;
        else
            k.miss = (k.miss ?? 0) + 1;
        k.was = { t: w.t, ok };
        say(m, ok ? "there, just as I expected" : "not where I expected. I had you wrong");
    }
    delete k.guess;
    k.saw = [...k.saw, { t: a.t, x: a.x, y: a.y }].sort((p, q) => p.t - q.t).slice(-KEEP);
    const r = read(k.saw);
    if (r) {
        k.guess = { x: Math.max(60, Math.min(840, r.at.x)), y: Math.max(60, Math.min(580, r.at.y)), habit: r.habit, made: w.t, until: w.t + 60 };
        say(m, `you ${HABITS[r.habit]}. I will wait for you`);
    }
    else if (k.saw.length >= 3)
        say(m, "you follow no pattern I can find");
    return true;
}
/** it walks to where it expects you and waits; returns its pace */
export function stalk(w, m, dt, say) {
    const g = m.know?.guess;
    if (!g)
        return;
    if (w.t > g.until) {
        delete m.know.guess;
        say(m, "you never came. Was I wrong?");
        return;
    }
    m.heading = Math.atan2(g.y - m.y, g.x - m.x);
    return Math.hypot(g.x - m.x, g.y - m.y) > 80 ? 40 * dt : 0;
}
/** minds close enough to talk pool what each has seen of you */
export function gossip(w, open, say) {
    w.minds.forEach((a, i) => w.minds.slice(i + 1).forEach((b) => {
        if (a.trip || b.trip || Math.hypot(a.x - b.x, a.y - b.y) > 90 || !open(a, b))
            return;
        for (const [to, from] of [[a, b], [b, a]])
            if ((from.know?.saw ?? []).filter((s) => notice(w, to, s, say)).length)
                say(to, `${from.name} told me what you did`);
    }));
}
