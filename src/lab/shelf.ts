import { TRIALS } from "./trials.js";
import { flipPath, forge } from "./forge.js";
import type { CustomTrial, Goal, ProbePos } from "./forge.js";
import { lawsOf } from "./world.js";
import type { WorldSpec } from "./world.js";

/**
 * The Shelf: trials made with the Trial Forge itself, shipped with the game. Each entry is built by `forge()` at first
 * use, so it carries the same seal as a shared link: it fails as it starts and the author's repair passes. Nothing here is
 * a special case of the trial engine; a shelf trial is a link that never needed sending.
 */
export interface ShelfEntry { id: string; trial: CustomTrial }

interface Recipe { id: string; name: string; goal: Goal; t: number; probe: ProbePos; /** the broken world */ start: () => WorldSpec; /** how the author repairs it (absent = the free law's other setting) */ repair?: (w: WorldSpec) => WorldSpec; free?: "path"; /** probe trials without a free law: where the author left the probe */ solved?: ProbePos }

const straight = (w: WorldSpec): WorldSpec => ({ ...w, laws: { ...lawsOf(w), path: "straight" } });

const RECIPES: Recipe[] = [
  {
    // The Shadow of the Well, flipped: the probe cannot move, the route can. On chords the slow well hides S and the probe
    // hears R's effects first; a signal that chooses its route goes round the well and arrives in order.
    id: "round-well", name: "Round the Well", goal: { kind: "causal" }, t: 80, probe: { x: 86, y: 48 }, free: "path",
    start: () => straight((TRIALS.find((t) => t.id === "shadow") as { world(): WorldSpec }).world()),
  },
  {
    // Two relays of one world are not the only thing a bent route fixes: a third source, heard from the far side of the well,
    // arrives out of the order it was sent. Same knob, a different instrument (ORDERED, not CAUSAL).
    id: "crossed-echoes", name: "Crossed Echoes", goal: { kind: "ordered" }, t: 80, probe: { x: 78, y: 78 }, free: "path",
    start: () => {
      const w = straight((TRIALS.find((t) => t.id === "shadow") as { world(): WorldSpec }).world());
      return { ...w, emitters: [...w.emitters, { id: "T", domain: "root", pos: [15, 85], period: 5.5, phase: 0, hue: 130 }] };
    },
  },
  {
    // v1.67: the first shelf trial that needs the BOOM. M crosses at twice the signal speed: ahead of it pulses arrive
    // in reverse, behind it they arrive stretched but in order. The probe is the knob.
    id: "outrun", name: "Outrun", goal: { kind: "ordered" }, t: 16, probe: { x: 86, y: 50 }, solved: { x: 54, y: 50 },
    repair: (w) => w,
    start: () => ({
      v: 1, rootSpeed: 6, domains: [],
      emitters: [
        { id: "M", domain: "root", pos: [8, 50], period: 1, phase: 0, hue: 190, vx: 12 },
        { id: "S", domain: "root", pos: [50, 20], period: 2.5, phase: 0, hue: 40 },
        { id: "T", domain: "root", pos: [50, 80], period: 2.5, phase: 0, hue: 130 },
      ],
    }),
  },
];

let built: ShelfEntry[] | null = null;

/** The shelf, forged on first use. Throws if a recipe stops being sealable (the tests catch that). */
export function shelf(): ShelfEntry[] {
  if (built) return built;
  built = RECIPES.map((r) => {
    const start = r.start();
    const solved = r.repair ? r.repair(start) : flipPath(start);
    const res = forge(r.name, r.goal, r.t, start, solved, r.probe, r.solved ?? r.probe, r.free);
    if (!res.ok) throw new Error(`shelf: ${r.id} cannot be sealed: ${res.why}`);
    return { id: `shelf:${r.id}`, trial: res.trial };
  });
  return built;
}
