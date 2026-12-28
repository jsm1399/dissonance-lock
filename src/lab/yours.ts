// YOUR UNIVERSE: one set of rules, judged by every real measurement we hold.
import { THEIR_LAWS } from "./wormhole.js";
import { LENSES, passes as lensPasses, sigmas, openWeigh } from "./weigh.js";
import { SPEEDS, passes as racePasses, verdict } from "./race.js";
import { DIMS, STARTS, SHARP, judge as leakJudge } from "./leak.js";
import { judge as starJudge, holds } from "./realstar.js";
import { PULLS, OUR_PULL, whole, verdict as pullVerdict, openMercury } from "./mercury.js";
import { openEvery } from "./every.js";
import { openWhole } from "./whole.js";
import { HELD, AMOUNTS, both as spinVerdict, openGalaxy } from "./galaxy.js";

/** indexes into THEIR_LAWS, SPEEDS, DIMS, STARTS, PULLS, HELD and AMOUNTS */
export interface Rules { law: number; speed: number; dims: number; start: number; pull: number; held: number; amount: number }
export const OURS: Rules = { law: 0, speed: 4, dims: 0, start: 0, pull: OUR_PULL, held: 1, amount: 1 };
export interface Result { name: string; state: "pass" | "fail" | "open"; line: string }
const mine: Rules = { ...OURS };

export function results(u: Rules): Result[] {
  const k = THEIR_LAWS[u.law]![1], bad = LENSES.find((l) => !lensPasses(l, k)), d = SPEEDS[u.speed]![1];
  const rule = { dims: DIMS[u.dims]!, start: STARTS[u.start]!, sharp: SHARP[0]! };
  const leaks = [leakJudge(rule, 0), leakJudge(rule, 1)], ok = leaks.filter((l) => l.passes).length;
  // the flare can feel a whole other dimension; a change of a thousandth or less is far below its wobble
  const other = whole(u.pull), space = other ? PULLS[u.pull]![1] + 1 : 1;
  const star = holds(starJudge(k, space, true).miss), orbit = pullVerdict(u.pull);
  const spin = other ? { state: "open" as const, line: `Not judged in ${PULLS[u.pull]![0]}D: this test assumes our three-dimensional pull.` } : spinVerdict(u.held, u.amount);
  return [
    { name: "WEIGHED STARS", state: other ? "open" : bad ? "fail" : "pass", line: other ? `Not judged in ${PULLS[u.pull]![0]}D: a ring's size then needs a new length we have no number for.` : bad ? `${bad.name}: its ring is ${sigmas(bad, k).toFixed(1)} error bars from yours.` : "Both measured rings are the size your gravity predicts." },
    { name: "GRAVITY RACE", state: racePasses(d) ? "pass" : "fail", line: verdict(d).replace(/^\w+: /, "") },
    { name: "GRAVITY LEAK", state: ok === 2 ? "pass" : ok ? "open" : "fail", line: `The ripple should seem ${leaks[0]!.sounds.toFixed(0)} million parsecs away; it sounded 44.${ok === 1 ? " The answer depends on which expansion rate is right." : ""}` },
    { name: "REAL STAR", state: star ? "open" : "fail", line: star ? "Your rule can fit this flare, but so can half and double gravity: it cannot decide." : "Your rule cannot make the flare that was seen." },
    { name: "MERCURY'S ORBIT", state: orbit.state, line: orbit.line },
    { name: "TWO GALAXIES' SPIN", state: spin.state, line: spin.line },
  ];
}

const COLOUR = { pass: "#8dffc8", fail: "#ff7a66", open: "#ffd278" } as const;
const WORD = { pass: "SURVIVES", fail: "BREAKS", open: "CANNOT TELL" } as const;
const AT: readonly (readonly [number, number])[] = [[150, 100], [810, 100], [150, 265], [810, 265], [335, 360], [625, 360]];

export function openYours(parent: HTMLElement, gone: () => void, enter: (test: number, u: Rules) => void): () => void {
  const root = document.createElement("div"), c = document.createElement("canvas"), bar = document.createElement("div"), text = document.createElement("div");
  root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;padding:10px;overflow:auto";
  c.width = 960; c.height = 470; c.style.cssText = "width:min(960px,100%,105vh);border:1px solid #24405a;flex:none;cursor:pointer";
  bar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;justify-content:center"; text.style.cssText = "max-width:960px;line-height:1.45;text-align:center";
  let now = results(mine), frame = 0;
  const shut = (): void => { cancelAnimationFrame(frame); root.remove(); };
  const close = (): void => { shut(); gone(); };
  const step = (i: number): void => { shut(); enter(i, { ...mine }); };
  const button = (label: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement("button"); b.textContent = label;
    b.style.cssText = "font:13px system-ui,sans-serif;padding:7px 12px;background:#0b1a2a;color:#e8f1ff;border:1px solid #7fdbca;cursor:pointer";
    b.onclick = () => { act(); b.blur(); }; bar.append(b); return b;
  };
  const change = (key: keyof Rules, size: number) => (): void => { mine[key] = (mine[key] + 1) % size; now = results(mine); label(); };
  const law = button("", change("law", THEIR_LAWS.length)), speed = button("", change("speed", SPEEDS.length));
  const dims = button("", change("dims", DIMS.length)), start = button("", change("start", STARTS.length));
  const pulls = button("", change("pull", PULLS.length));
  const held = button("", change("held", HELD.length)), much = button("", change("amount", AMOUNTS.length));
  button("THE WHOLE VERDICT", () => step(6)); button("RIDE MERCURY", () => step(4)); button("THEIR GALAXY", () => step(5));
  button("BACK TO OURS", () => { Object.assign(mine, OURS); now = results(mine); label(); });
  button("CLOSE (Esc)", close);
  const label = (): void => {
    law.textContent = `GRAVITY STRENGTH: ${THEIR_LAWS[mine.law]![0]}`; speed.textContent = `RIPPLE SPEED: ${SPEEDS[mine.speed]![0]}`;
    dims.textContent = `LEAK DIMENSIONS: ${DIMS[mine.dims]}`; start.textContent = `LEAK STARTS: ${STARTS[mine.start]} Mpc`;
    pulls.textContent = `PULL DIMENSIONS: ${PULLS[mine.pull]![0]}`;
    held.textContent = `GALAXIES HELD BY: ${HELD[mine.held]}`; much.textContent = mine.held === 0 ? "NOTHING ADDED" : `${mine.held === 1 ? "DARK MATTER" : "WEAK-PULL SETTING"}: ${AMOUNTS[mine.amount]![0]}`;
    text.innerHTML = now.map((r) => `<div><b style="color:${COLOUR[r.state]}">${r.name}: ${WORD[r.state]}</b> ${r.line}</div>`).join("") +
      `<div style="font-size:11px;opacity:0.7;margin-top:6px">Click a world to step into its test. PULL DIMENSIONS count space (ours is 3) and change gravity's pull at every distance, as THEIR SPACE does. LEAK DIMENSIONS count spacetime (ours is 4) and only fade ripples. Orbits cannot test overall gravity strength; the strength setting here is how much light bends. GALAXIES HELD BY is its own rule; a weak-pull change does nothing where pull is as strong as at Mercury, and is not judged against starlight here. Surviving these six does not make a universe real. Sources are inside each test.</div>`;
  };
  c.onclick = (e: MouseEvent) => {
    const box = c.getBoundingClientRect(), x = (e.clientX - box.left) * 960 / box.width, y = (e.clientY - box.top) * 470 / box.height;
    const i = AT.findIndex(([a, b]) => Math.hypot(x - a, y - b) < 70); if (i >= 0) step(i);
  };
  const paint = (time: number): void => {
    if (!root.isConnected) return;
    const g = c.getContext("2d")!, t = Math.max(0, time) / 1000, broken = now.filter((r) => r.state === "fail").length;
    const dot = (x: number, y: number, r: number, colour: string): void => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
    const say = (s: string, x: number, y: number, colour: string, size: number): void => { g.fillStyle = colour; g.font = `${size}px system-ui,sans-serif`; g.textAlign = "center"; g.fillText(s, x, y); };
    g.fillStyle = "#02040a"; g.fillRect(0, 0, 960, 470);
    for (let i = 0; i < 220; i++) dot((i * 367 + i * i * 29) % 960, (i * 211 + i * i * 17) % 470, 1, "#3d5266");
    AT.forEach(([x, y], i) => {
      const r = now[i]!, colour = COLOUR[r.state], fail = r.state === "fail";
      // each measurement sends its signal home; in a broken one it never arrives
      const reach = fail ? 0.5 : 1;
      g.strokeStyle = colour; g.lineWidth = 2; g.setLineDash(r.state === "open" ? [6, 8] : []);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (480 - x) * reach, y + (200 - y) * reach); g.stroke(); g.setLineDash([]);
      for (let n = 0; n < 3; n++) { const p = ((t * 0.3 + n / 3) % 1) * reach; dot(x + (480 - x) * p, y + (200 - y) * p, 4, colour); }
      if (fail) for (let n = 0; n < 12; n++) { const a = n * 0.52 + i, far = 8 + ((t * 40 + n * 13) % 34); dot((x + 480) / 2 + far * Math.cos(a), (y + 200) / 2 + far * Math.sin(a), 2, colour); }
      g.globalAlpha = 0.18; dot(x, y, 56 + 4 * Math.sin(t * 2 + i), colour); g.globalAlpha = 1; dot(x, y, 34, "#0b1a2a");
      g.strokeStyle = colour; g.beginPath(); g.arc(x, y, 34, 0, 2 * Math.PI); g.stroke();
      if (fail) { g.beginPath(); g.moveTo(x - 24, y - 24); g.lineTo(x + 4, y - 3); g.lineTo(x - 8, y + 9); g.lineTo(x + 22, y + 26); g.stroke(); }
      say(r.name, x, y + 78, "#e8f1ff", 15); say(WORD[r.state], x, y + 96, colour, 13);
    });
    dot(480, 200, 22, "#4f9dff"); say("EARTH", 480, 160, "#e8f1ff", 13);
    say(broken ? `YOUR UNIVERSE BREAKS ON ${broken} OF 6` : "YOUR UNIVERSE SURVIVES", 480, 40, broken ? COLOUR.fail : COLOUR.pass, 24);
    frame = requestAnimationFrame(paint);
  };
  root.append(c, bar, text); parent.append(root); label(); frame = requestAnimationFrame(paint);
  return close;
}

/** the weighed stars on their own screen, for stepping into from YOUR UNIVERSE */
export function openStars(parent: HTMLElement, law: number, gone: () => void, dim = 3): () => void {
  const root = document.createElement("div"), b = document.createElement("button"), view = openWeigh();
  root.style.cssText = "position:absolute;inset:0;z-index:60;background:#02040a;color:#e8f1ff;font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;padding:10px;overflow:auto";
  view.el.style.cssText = "max-width:640px"; view.draw(law, dim);
  const intro = view.el.firstElementChild;
  if (intro) intro.innerHTML = intro.innerHTML.replace("change GRAVITY above", "set in YOUR UNIVERSE");
  const close = (): void => { root.remove(); gone(); };
  b.textContent = "BACK (Esc)"; b.onclick = close; root.append(view.el, b); parent.append(root);
  return close;
}

/** Mercury's orbit on its own screen; dimensions changed there stay in your universe */
/** the whole verdict reads and changes the same universe */
export function openVerdict(parent: HTMLElement, gone: () => void): () => void {
  return openWhole(parent, mine, gone);
}
export function openSystem(parent: HTMLElement, pull: number, gone: () => void): () => void {
  return openMercury(parent, pull, gone, (p) => { mine.pull = p; });
}

/** every galaxy at once; your rule changes only when you put one in */
export function openAll(parent: HTMLElement, gone: () => void): () => void {
  return openEvery(parent, 0, 1, gone, (held, amount) => { mine.held = held; mine.amount = amount; }, false);
}

/** the galaxy on its own screen; entered from YOUR UNIVERSE it edits your rule, otherwise only when asked */
export function openSpin(parent: HTMLElement, gone: () => void, from?: Rules): () => void {
  return openGalaxy(parent, from ? from.held : 0, from ? from.amount : 1, gone, (held, amount) => { mine.held = held; mine.amount = amount; }, !!from);
}
