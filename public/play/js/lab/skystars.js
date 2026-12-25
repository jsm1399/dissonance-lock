/** Our real bright stars. RA, Dec (J2000, degrees) and magnitude from the IAU Catalog of Star Names; the joining lines are ours. */
export const STARS = [
    // Orion 0-7: Betelgeuse, Rigel, Bellatrix, Saiph, Alnitak, Alnilam, Mintaka, Meissa
    [88.793, 7.407, 0.45], [78.634, -8.202, 0.18], [81.283, 6.35, 1.64], [86.939, -9.67, 2.07], [85.19, -1.943, 1.74], [84.053, -1.202, 1.69], [83.002, -0.299, 2.25], [83.784, 9.934, 3.39],
    // Plough 8-14: Dubhe, Merak, Phecda, Megrez, Alioth, Mizar, Alkaid
    [165.932, 61.751, 1.81], [165.46, 56.382, 2.34], [178.458, 53.695, 2.41], [183.857, 57.033, 3.32], [193.507, 55.96, 1.76], [200.981, 54.925, 2.23], [206.885, 49.313, 1.85],
    // Cassiopeia 15-18: Caph, Schedar, Ruchbah, Segin
    [2.295, 59.15, 2.28], [10.127, 56.537, 2.24], [21.454, 60.235, 2.66], [28.599, 63.67, 3.35],
    // Southern Cross 19-22: Acrux, Gacrux, Mimosa, Imai
    [186.65, -63.099, 1.33], [187.791, -57.113, 1.59], [191.93, -59.689, 1.25], [183.786, -58.749, 2.75],
    // Summer triangle 23-25: Vega, Deneb, Altair
    [279.235, 38.784, 0.03], [310.358, 45.28, 1.25], [297.696, 8.868, 0.76],
    // Sirius, Procyon, Aldebaran, Elnath, Capella, Castor, Pollux, Regulus
    [101.287, -16.716, -1.45], [114.825, 5.225, 0.4], [68.98, 16.509, 0.87], [81.573, 28.607, 1.65], [79.172, 45.998, 0.08], [113.649, 31.888, 1.98], [116.329, 28.026, 1.16], [152.093, 11.967, 1.36],
    // Arcturus, Spica, Antares, Canopus, Fomalhaut, Achernar, Rigil Kentaurus, Hadar, Polaris
    [213.915, 19.182, -0.05], [201.298, -11.161, 0.98], [247.352, -26.432, 1.06], [95.988, -52.696, -0.62], [344.413, -29.622, 1.17], [24.429, -57.237, 0.45], [219.902, -60.834, -0.01], [210.956, -60.373, 0.61], [37.955, 89.264, 2.13],
];
const LINES = [[0, 4], [4, 3], [3, 1], [1, 6], [6, 2], [2, 7], [7, 0], [4, 5], [5, 6], [8, 9], [9, 10], [10, 11], [11, 8], [11, 12], [12, 13], [13, 14], [15, 16], [16, 17], [17, 18], [19, 20], [21, 22], [23, 24], [24, 25], [25, 23]];
const N = 720, M = 360, D = Math.PI / 180;
let map = null;
function chart() {
    const m = new Uint8Array(N * M);
    const put = (ra, dec, v) => {
        const i = Math.floor((((ra % 360) + 360) % 360) * 2), j = Math.min(M - 1, Math.max(0, Math.floor((dec + 90) * 2)));
        if (v > m[j * N + i])
            m[j * N + i] = v;
    };
    const unit = (s) => [Math.cos(s[1] * D) * Math.cos(s[0] * D), Math.cos(s[1] * D) * Math.sin(s[0] * D), Math.sin(s[1] * D)];
    for (const [a, b] of LINES) {
        const p = unit(STARS[a]), q = unit(STARS[b]);
        for (let k = 0; k <= 200; k++) {
            const v = p.map((x, n) => x + (q[n] - x) * k / 200);
            put(Math.atan2(v[1], v[0]) / D, Math.asin(v[2] / Math.hypot(...v)) / D, 1);
        }
    }
    for (const [ra, dec, mag] of STARS) {
        const size = Math.max(0.5, 1.4 - 0.35 * mag), wide = size / Math.max(0.02, Math.cos(dec * D));
        for (let y = -size; y <= size; y += 0.25)
            for (let x = -wide; x <= wide; x += 0.25)
                if (Math.hypot(x / wide, y / size) <= 1)
                    put(ra + x, dec + y, 2);
    }
    return m;
}
export function ourSky(ra, dec) {
    map ??= chart();
    const i = Math.floor((((ra % 360) + 360) % 360) * 2), j = Math.min(M - 1, Math.max(0, Math.floor((dec + 90) * 2)));
    const v = map[j * N + i];
    return v === 2 ? [255, 255, 255] : v === 1 ? [60, 125, 145] : [4, 7, 16];
}
