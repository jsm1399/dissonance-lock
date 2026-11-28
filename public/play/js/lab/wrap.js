/**
 * Greedy word wrap with a hard line budget. Pure: the caller supplies the text measure (canvas `measureText`).
 * Guarantees: at most `maxLines` lines, and every line fits `maxW` unless a single character is itself wider.
 * When the text does not fit, the last line ends in an ellipsis instead of running off the screen.
 */
export function wrapLines(measure, s, maxW, maxLines) {
    const fit = (t) => {
        if (measure(t) <= maxW)
            return t;
        let u = t;
        while (u.length > 1 && measure(`${u}…`) > maxW)
            u = u.slice(0, -1);
        return `${u.trimEnd()}…`;
    };
    const words = s.split(/\s+/).filter((x) => x.length > 0);
    const lines = [];
    let cur = "";
    for (let i = 0; i < words.length; i++) {
        const test = cur ? `${cur} ${words[i]}` : words[i];
        if (measure(test) <= maxW) {
            cur = test;
            continue;
        }
        if (!cur) { // one word wider than the line
            if (lines.length === maxLines - 1)
                return [...lines, fit(words.slice(i).join(" "))];
            lines.push(fit(words[i]));
            continue;
        }
        if (lines.length === maxLines - 1)
            return [...lines, fit(`${cur} ${words.slice(i).join(" ")}`)];
        lines.push(cur);
        cur = words[i];
    }
    if (cur)
        lines.push(cur);
    return lines.slice(0, maxLines).map((l) => fit(l));
}
