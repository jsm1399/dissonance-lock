/** What you bring back from the other universe: the rules you left set, and what follows from them. */
import { THEIR_LAWS, THEIR_SPACES, ringDeg } from "./wormhole.js";
import { fateLine, orbit } from "./orbit.js";

export function homecoming(law: number, space: number, speed: number): string[] {
  const [name, bend] = THEIR_LAWS[law]!, dim = THEIR_SPACES[space]!;
  return [
    `Over there you left: gravity ${name}, ${dim}D space, planet thrown at ${Math.round(speed * 100)}% of circle speed.`,
    `Your planet: ${fateLine(orbit(dim, speed), 1)}.`,
    bend ? `Their mass smears the galaxy behind it into a ring ${ringDeg(bend, dim).toFixed(1)}° in radius.` : "Their mass bends no light: the galaxy behind it shows as it is.",
    "At home space has 3 dimensions, and light passing the Sun bends by the amount Einstein predicted, as measured.",
    "What happened over there follows from invented rules. It is not a prediction about our universe.",
  ];
}
