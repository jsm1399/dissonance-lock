export const DIM_MIN = 2;
export const DIM_MAX = 6;
export const LAWFUL = { time: "local", medium: "strata", dim: 2, loss: 0, noise: 0, gauss: "holds", path: "straight" };
export const SPREAD_MAX = 8;
export const LOSSPOW_STEPS = [0.5, 1.5, 2];
export const LOSSPOW_MAX = 4;
export const LIMIT_STEPS = [1, 1.5, 2, 4, 8];
export const LIMIT_MAX = 64;
export const NOISEPOW_STEPS = [0.5, 1.5, 2];
export const NOISEPOW_MAX = 4;
/** One click of the SPREAD knob walks these, then returns to AUTO (absent). */
export const SPREAD_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
export const LOSS_STEPS = [0, 0.01, 0.03, 0.1];
export const NOISE_STEPS = [0, 0.02, 0.06];
export const cloneLaws = (l) => ({ ...l });
export const isLawful = (l) => l.time === LAWFUL.time && l.medium === LAWFUL.medium && l.dim === LAWFUL.dim &&
    l.loss === LAWFUL.loss && l.noise === LAWFUL.noise && l.gauss === LAWFUL.gauss && l.path === LAWFUL.path && l.spread === undefined && l.lossPow === undefined && l.limit === undefined && l.noisePow === undefined;
const fin = (x) => typeof x === "number" && Number.isFinite(x);
/** Human-readable problems; empty array = valid. */
export function validateLaws(l) {
    const e = [];
    if (l.time !== "local" && l.time !== "global")
        e.push("time law must be local|global");
    if (l.medium !== "strata" && l.medium !== "uniform")
        e.push("medium law must be strata|uniform");
    if (!Number.isInteger(l.dim) || l.dim < DIM_MIN || l.dim > DIM_MAX)
        e.push(`dim must be an integer in ${DIM_MIN}..${DIM_MAX}`);
    if (!fin(l.loss) || l.loss < 0 || l.loss > 1)
        e.push("loss must be in [0,1]");
    if (!fin(l.noise) || l.noise < 0 || l.noise > 1)
        e.push("noise must be in [0,1]");
    if (l.gauss !== "holds" && l.gauss !== "leaky" && l.gauss !== "runaway")
        e.push("gauss must be holds|leaky|runaway");
    if (l.path !== "straight" && l.path !== "bent")
        e.push("path law must be straight|bent");
    if (l.spread !== undefined && (!fin(l.spread) || l.spread < 0 || l.spread > SPREAD_MAX))
        e.push(`spread must be in [0,${SPREAD_MAX}]`);
    if (l.lossPow !== undefined && (!fin(l.lossPow) || l.lossPow <= 0 || l.lossPow > LOSSPOW_MAX))
        e.push(`lossPow must be in (0,${LOSSPOW_MAX}]`);
    if (l.limit !== undefined && (!fin(l.limit) || l.limit <= 0 || l.limit > LIMIT_MAX))
        e.push(`limit must be in (0,${LIMIT_MAX}]`);
    if (l.noisePow !== undefined && (!fin(l.noisePow) || l.noisePow <= 0 || l.noisePow > NOISEPOW_MAX))
        e.push(`noisePow must be in (0,${NOISEPOW_MAX}]`);
    return e;
}
/** Strict parse of untrusted data: undefined -> LAWFUL, anything malformed -> null. */
export function parseLaws(raw) {
    if (raw === undefined || raw === null)
        return cloneLaws(LAWFUL);
    if (typeof raw !== "object")
        return null;
    const j = raw;
    const l = {
        time: j.time, medium: j.medium, dim: j.dim,
        loss: j.loss, noise: j.noise, gauss: j.gauss,
        path: (j.path === undefined ? "straight" : j.path), // links made before v1.1 have no path law
        ...(j.spread === undefined ? {} : { spread: j.spread }),
        ...(j.lossPow === undefined ? {} : { lossPow: j.lossPow }),
        ...(j.limit === undefined ? {} : { limit: j.limit }),
        ...(j.noisePow === undefined ? {} : { noisePow: j.noisePow }),
    };
    return validateLaws(l).length === 0 ? l : null;
}
/** Γ(n/2) for integer n >= 1, exactly via the half-integer recurrence. */
function gammaHalf(n) {
    let g = n % 2 === 0 ? 1 : Math.sqrt(Math.PI); // Γ(1) or Γ(1/2)
    for (let x = n % 2 === 0 ? 1 : 0.5; x < n / 2 - 1e-9; x += 1)
        g *= x;
    return g;
}
/** Surface measure of the unit (D-1)-sphere in D dimensions (D=2: 2π, D=3: 4π, D=4: 2π²). */
export const sphereArea = (D) => (2 * Math.pow(Math.PI, D / 2)) / gammaHalf(D);
/** Emitters have a finite core; inside it nothing dilutes. */
export const CORE = 1;
/** Exponent n in flux ∝ r^-n for these laws. */
export function spreadExponent(l) {
    if (l.spread !== undefined)
        return l.spread;
    return l.gauss === "holds" ? l.dim - 1 : l.gauss === "leaky" ? l.dim : Math.max(0, l.dim - 2);
}
/** Flux density at distance r from an emission of total energy `e` (before absorption). */
export function fluxDensity(l, e, r) {
    const rr = Math.max(CORE, r);
    return e / (sphereArea(l.dim) * Math.pow(rr, spreadExponent(l)));
}
/** Total energy crossing the whole (D-1)-sphere of radius r, given the flux density there. */
export function shellEnergy(l, flux, r) {
    const rr = Math.max(CORE, r);
    return flux * sphereArea(l.dim) * Math.pow(rr, l.dim - 1);
}
/** Dimensions (2..DIM_MAX) whose Gauss law balances a flux of r^-n: only dim - 1 = n. Empty for a fractional exponent. */
export function balancingDims(n, tol = 1e-9) {
    const out = [];
    for (let d = DIM_MIN; d <= DIM_MAX; d++)
        if (Math.abs(d - 1 - n) <= tol)
            out.push(d);
    return out;
}
/** Fraction of energy that survives a stretch of length x inside a domain. Exactly exp(-loss x) unless the absorption law is user-defined. */
export const transmit = (l, x) => Math.exp(-l.loss * Math.pow(x, l.lossPow ?? 1));
/** Fraction of information fidelity kept over a stretch of length x inside a shear well. Exactly exp(-noise x) unless the information law is user-defined. */
export const retain = (l, x) => Math.exp(-l.noise * Math.pow(x, l.noisePow ?? 1));
