/** One viewpoint in one invented universe, small enough to travel in a link (#u=). */
export interface Universe { law: number; space: number; speed: number; part: number; at: number; yaw: number; pitch: number; back: boolean }

/** speed: percent of circle speed, 0 = no planet; part and at: 0..1000; yaw and pitch: milliradians */
export const encodeUniverse = (u: Universe): string =>
  [1, u.law, u.space, u.speed, u.part, u.at, u.yaw, u.pitch, u.back ? 1 : 0].join(".");

export function decodeUniverse(code: string): Universe | null {
  if (!/^1(\.-?\d{1,6}){8}$/.test(code)) return null;
  const [, law, space, speed, part, at, yaw, pitch, back] = code.split(".").map(Number) as number[];
  const ok = (v: number, lo: number, hi: number): boolean => v >= lo && v <= hi;
  if (!ok(law!, 0, 3) || !ok(space!, 0, 3) || !(speed === 0 || ok(speed!, 50, 160)) || !ok(part!, 0, 1000) || !ok(at!, 0, 1000) || !ok(pitch!, -1500, 1500) || !ok(back!, 0, 1)) return null;
  return { law: law!, space: space!, speed: speed!, part: part!, at: at!, yaw: yaw!, pitch: pitch!, back: back === 1 };
}
