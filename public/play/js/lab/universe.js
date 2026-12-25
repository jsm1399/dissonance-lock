/** speed: percent of circle speed, 0 = no planet; part and at: 0..1000; yaw and pitch: milliradians */
export const encodeUniverse = (u) => [1, u.law, u.space, u.speed, u.part, u.at, u.yaw, u.pitch, u.back ? 1 : 0].join(".");
export function decodeUniverse(code) {
    if (!/^1(\.-?\d{1,6}){8}$/.test(code))
        return null;
    const [, law, space, speed, part, at, yaw, pitch, back] = code.split(".").map(Number);
    const ok = (v, lo, hi) => v >= lo && v <= hi;
    if (!ok(law, 0, 3) || !ok(space, 0, 3) || !(speed === 0 || ok(speed, 50, 160)) || !ok(part, 0, 1000) || !ok(at, 0, 1000) || !ok(pitch, -1500, 1500) || !ok(back, 0, 1))
        return null;
    return { law: law, space: space, speed: speed, part: part, at: at, yaw: yaw, pitch: pitch, back: back === 1 };
}
export const encodeRide = (r) => [1, r.law, r.space, r.speed, r.phase, r.yaw, r.pitch, r.ours ? 1 : 0].join(".");
export function decodeRide(code) {
    if (!/^1(\.-?\d{1,6}){7}$/.test(code))
        return null;
    const [, law, space, speed, phase, yaw, pitch, ours] = code.split(".").map(Number);
    const ok = (v, lo, hi) => v >= lo && v <= hi;
    if (!ok(law, 0, 3) || !ok(space, 0, 3) || !ok(speed, 50, 160) || !ok(phase, 0, 1000) || !ok(pitch, -1500, 1500) || !ok(ours, 0, 1))
        return null;
    return { law, space, speed, phase, yaw, pitch, ours: ours === 1 };
}
