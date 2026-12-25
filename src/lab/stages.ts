/** The Round Trip, stage by stage: what is measured, calculated, invented and left out. */
export const STAGES: ReadonlyArray<readonly [name: string, measured: string, computed: string, invented: string, left: string]> = [
  ["Hover at a black hole",
    "Sizes seen by the Event Horizon Telescope: Sgr A* 48.7 ± 7 millionths of an arcsecond (shadow estimate), M87* 42 ± 3 (bright ring, not quite the shadow edge). Sgr A*’s mass comes from star orbits; the M87* mass used here came from that ring, so M87* is not an independent check.",
    "Light paths, shadow size, clock rate and engine thrust, from Einstein’s gravity.", "The star pattern and star temperatures.", "Spin and the glowing gas."],
  ["Let go and fall", "Nothing. No observation from inside a black hole exists.", "Your time left, speed, sky and colour shifts, from Einstein’s gravity.", "The sky and star temperatures.", "Spin, tides on your body, and physics at the very centre."],
  ["The wormhole and their rules", "A search of about 50,000 quasars found none of the double images a giant wormhole would make (Takahashi and Asada 2013).", "Light paths through the Ellis wormhole; approximate bending by their mass.", "The wormhole’s matter, both skies, their mass, and their gravity and space settings.", "Stability, and strong bending near their mass."],
  ["Their planet", "Nothing over there. At home, a flare of bent light helped find a lone black hole (Sahu et al. 2022).", "The orbit under Newton’s pull for 2 to 5 dimensions, and the images and brightness in their sky. In 4D and 5D a circle nudged off balance falls in or flies away (Ehrenfest, 1917).", "The planet, mass, sizes and distances.", "Light delay."],
  ["Ride the planet", "Positions and brightness of 43 named stars (IAU Catalog of Star Names).", "Where those stars would appear from the moving planet, bent by their mass.", "The mass, the planet, and putting our stars behind it.", "Light delay, your own speed, and strong bending (drawn black)."],
  ["Come home", "Light passing the Sun bends by the amount Einstein predicted.", "The report: the settings you left and what followed from them.", "Everything that happened over there.", "A return trip from the planet’s surface: the flight starts beside the wormhole."],
  ["Share it", "Nothing new.", "A link stores only the settings and your viewpoint; the other browser redraws the picture.", "Nothing new.", "Black hole views and faint trails of earlier throws."],
];

export function openStages(parent: HTMLElement, from: number): void {
  parent.querySelector("[data-stages]")?.remove();
  const card = document.createElement("div"), text = document.createElement("div");
  card.dataset.stages = "";
  card.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(640px,90%);max-height:90%;overflow:auto;box-sizing:border-box;z-index:6;background:rgba(4,10,18,0.96);border:1px solid #7fdbca;color:#e8f1ff;padding:18px 24px;line-height:1.5";
  let at = from;
  const show = (): void => {
    const [name, ...parts] = STAGES[at]!;
    text.innerHTML = `<small>STAGE ${at + 1} OF ${STAGES.length}</small><br><b style="font-size:22px">${name}</b>` +
      parts.map((p, i) => `<p><b style="color:#ffd278">${["MEASURED", "CALCULATED", "INVENTED", "LEFT OUT"][i]}</b><br>${p}</p>`).join("");
  };
  card.append(text);
  for (const [label, act] of [["BACK", () => { at = Math.max(0, at - 1); show(); }], ["NEXT", () => { at = Math.min(STAGES.length - 1, at + 1); show(); }], ["CLOSE", () => card.remove()]] as const) {
    const b = document.createElement("button");
    b.style.cssText = "background:#0b1622;color:#7fdbca;border:1px solid #7fdbca;padding:8px 14px;margin-right:10px;cursor:pointer;font:inherit";
    b.textContent = label; b.onclick = act; card.append(b);
  }
  show(); parent.append(card);
}
