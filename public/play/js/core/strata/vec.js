export const vzero = (n) => Array.from({ length: n }, () => 0);
/** Plain loops over a preallocated array (no closures): identical arithmetic to map, markedly faster in the march. */
export const vadd = (a, b) => { const n = a.length, o = new Array(n); for (let i = 0; i < n; i++)
    o[i] = a[i] + b[i]; return o; };
export const vsub = (a, b) => { const n = a.length, o = new Array(n); for (let i = 0; i < n; i++)
    o[i] = a[i] - b[i]; return o; };
export const vscale = (a, k) => { const n = a.length, o = new Array(n); for (let i = 0; i < n; i++)
    o[i] = a[i] * k; return o; };
/** a + dir * s in one allocation (same arithmetic as vadd(a, vscale(dir, s))). */
export const vaxpy = (a, dir, s) => { const n = a.length, o = new Array(n); for (let i = 0; i < n; i++)
    o[i] = a[i] + dir[i] * s; return o; };
/** Plain loops: the march calls these millions of times, and the summation order is the same as a reduce from 0. */
export const vdot = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i++)
        s += a[i] * b[i];
    return s;
};
export const vlen = (a) => Math.sqrt(vdot(a, a));
export const vdist = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) {
        const d = a[i] - b[i];
        s += d * d;
    }
    return Math.sqrt(s);
};
