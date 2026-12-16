import { packJson, parseWorld, roundWorld, unpackJson } from "./world.js";
import type { WorldSpec } from "./world.js";

/**
 * A comparison as a link: both realities, which one is on screen, where the probe stands and which source the ledger
 * has focused. A is carried whole; B is carried as what differs from A, so a comparison costs little more than one world.
 */
export interface AbLink {
  a: WorldSpec;
  b: WorldSpec;
  /** the reality that is on screen (the one being edited) */
  editing: "A" | "B";
  probe: [number, number];
  z: number;
  w: number;
  /** the source whose row and path are open in the ledger */
  focus: string | null;
}

type Row = Record<string, unknown> & { id: string };
interface Part { ids?: string[]; set?: Record<string, Row> }
interface Delta { top?: Record<string, unknown>; domains?: Part; emitters?: Part }

const same = (x: unknown, y: unknown): boolean => JSON.stringify(x) === JSON.stringify(y);

function diffRows(a: readonly Row[], b: readonly Row[]): Part | undefined {
  const byId = new Map(a.map((r) => [r.id, r]));
  const set: Record<string, Row> = {};
  for (const r of b) if (!byId.has(r.id) || !same(byId.get(r.id), r)) set[r.id] = r;
  const ids = same(a.map((r) => r.id), b.map((r) => r.id)) ? undefined : b.map((r) => r.id);
  if (!ids && Object.keys(set).length === 0) return undefined;
  return { ...(ids ? { ids } : {}), ...(Object.keys(set).length > 0 ? { set } : {}) };
}

function applyRows(a: readonly Row[], p: Part | undefined): Row[] {
  if (!p) return a.map((r) => ({ ...r }));
  const byId = new Map(a.map((r) => [r.id, r]));
  const ids = p.ids ?? a.map((r) => r.id);
  return ids.map((id) => {
    const r = p.set?.[id] ?? byId.get(id);
    if (!r || typeof r !== "object") throw new Error(`missing row ${id}`);
    return { ...r, id };
  });
}

/** What B changes in A, by top-level field; domains and emitters by id. */
export function deltaOf(a: WorldSpec, b: WorldSpec): Delta {
  const A = a as unknown as Record<string, unknown>, B = b as unknown as Record<string, unknown>;
  const top: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (k === "domains" || k === "emitters") continue;
    if (!same(A[k], B[k])) top[k] = B[k] === undefined ? null : B[k];
  }
  const domains = diffRows(a.domains as unknown as Row[], b.domains as unknown as Row[]);
  const emitters = diffRows(a.emitters as unknown as Row[], b.emitters as unknown as Row[]);
  return { ...(Object.keys(top).length > 0 ? { top } : {}), ...(domains ? { domains } : {}), ...(emitters ? { emitters } : {}) };
}

/** B from A and a delta (untrusted: the result is parsed strictly by the caller). */
export function applyDelta(a: WorldSpec, d: Delta): unknown {
  const out: Record<string, unknown> = JSON.parse(JSON.stringify(a)) as Record<string, unknown>;
  for (const [k, v] of Object.entries(d.top ?? {})) { if (v === null) delete out[k]; else out[k] = v; }
  out.domains = applyRows(a.domains as unknown as Row[], d.domains);
  out.emitters = applyRows(a.emitters as unknown as Row[], d.emitters);
  return out;
}

const num = (x: unknown, dflt = 0): number => (typeof x === "number" && Number.isFinite(x) ? x : dflt);
const r2 = (x: number): number => Math.round(x * 1000) / 1000;

export function encodeAB(ab: AbLink): string {
  const a = roundWorld(ab.a), b = roundWorld(ab.b);
  const out: Record<string, unknown> = {
    a, d: deltaOf(a, b), p: [r2(ab.probe[0]), r2(ab.probe[1])],
    ...(ab.editing === "A" ? { e: 0 } : {}),
    ...(ab.z !== 0 ? { z: r2(ab.z) } : {}), ...(ab.w !== 0 ? { w: r2(ab.w) } : {}),
    ...(ab.focus ? { f: ab.focus } : {}),
  };
  return packJson(out);
}

/** null on anything malformed: both worlds must parse and validate on their own. */
export function decodeAB(s: string): AbLink | null {
  try {
    const j = unpackJson(s) as Record<string, unknown> | undefined;
    if (!j || typeof j !== "object" || !j.a || typeof j.a !== "object") return null;
    const a = parseWorld(j.a);
    if (!a) return null;
    const d = (j.d && typeof j.d === "object" ? j.d : {}) as Delta;
    const b = parseWorld(applyDelta(a, d));
    if (!b) return null;
    const p = Array.isArray(j.p) ? j.p : [];
    return {
      a, b, editing: j.e === 0 ? "A" : "B",
      probe: [num(p[0], 50), num(p[1], 50)], z: num(j.z), w: num(j.w),
      focus: typeof j.f === "string" && j.f.length > 0 && j.f.length <= 40 ? j.f : null,
    };
  } catch {
    return null;
  }
}
