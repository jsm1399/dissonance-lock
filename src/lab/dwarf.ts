// DDO 154, a small gas-rich galaxy, the second test for the rules in galaxy.ts.
// Speeds and visible matter: SPARC (Lelli, McGaugh & Schombert 2016, AJ 152, 157), DDO154_rotmod.dat, distance 4.04 Mpc.
//   Transcribed from two public copies of that file that agree line for line.
// Vgas already includes helium; Vdisk is for stars weighing 1 Sun per Sun of 3.6 µm light.
// Dark halo: a cored (pseudo-isothermal) halo, its two numbers fitted by us to this curve, so it is no test.

/** radius kpc, measured speed km/s, its error, gas part, star part at weight 1 */
export const ROWS: readonly (readonly [number, number, number, number, number])[] = [
  [0.49, 13.8, 1.6, 3.74, 12.31], [0.99, 21.6, 0.8, 7.46, 14.55], [1.48, 28.9, 0.7, 10.87, 12.95], [1.97, 34.3, 0.5, 13.32, 11.54],
  [2.47, 38.2, 0.4, 14.77, 10.18], [2.96, 42.0, 0.2, 16.2, 9.16], [3.46, 44.6, 0.2, 17.6, 8.37], [3.95, 46.3, 0.2, 17.91, 7.77],
  [4.44, 47.4, 0.3, 17.48, 7.29], [4.94, 48.2, 0.6, 16.93, 6.89], [5.43, 47.4, 0.7, 16.28, 6.55], [5.92, 45.5, 1.3, 15.64, 6.26],
];
/** what a star weighs for its light: the usual range, then the near-weightless case */
export const WEIGHTS = [0.7, 0.2, 0.05] as const;
/** central density (Suns per kpc³) and core radius (kpc) fitted for each weight */
export const HALOS: readonly (readonly [number, number])[] = [[2.046e7, 1.769], [3.101e7, 1.324], [3.561e7, 1.207]];

const first = ROWS[0]!, last = ROWS[ROWS.length - 1]!;
/** column i at radius r: straight lines between the rows */
function between(r: number, i: 1 | 3 | 4): number {
  let n = 1; while (n < ROWS.length - 1 && ROWS[n]![0] < r) n++;
  const a = ROWS[n - 1]!, b = ROWS[n]!;
  return a[i] + (b[i] - a[i]) * (r - a[0]) / (b[0] - a[0]);
}
const squared = (row: (i: 3 | 4) => number, mass: number): number => row(3) ** 2 + WEIGHTS[mass]! * row(4) ** 2;
/** speed² from visible matter: like a solid body inside the first row, like a point mass beyond the last */
export function seen(r: number, mass: number): number {
  if (r < first[0]) return squared((i) => first[i], mass) * (r / first[0]) ** 2;
  if (r > last[0]) return squared((i) => last[i], mass) * last[0] / r;
  return squared((i) => between(r, i), mass);
}
/** the speed measured there; flat beyond the last row */
export const clocked = (r: number): number => r < first[0] ? first[1] * r / first[0] : r > last[0] ? last[1] : between(r, 1);
export function halo(r: number, mass: number): number {
  const [rho, core] = HALOS[mass]!;
  return 4 * Math.PI * 4.30091e-6 * rho * core * core * (1 - core / r * Math.atan(r / core));
}
