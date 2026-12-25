import type { Point } from "../generation/geography.ts";
import type { Landmark } from "../generation/neighborhood.ts";
import { lightRail } from "../streets/lightRail.ts";
import { green } from "./transit.ts";
import avenue from "../../data/huntington.json" with { type: "json" };

type Section = Omit<
  Parameters<typeof lightRail>[0],
  "id" | "name" | "canopy" | "color" | "panel" | "incline"
> & { station?: string; sign?: string };
const sections = avenue.sections as unknown as Section[];
export const street = avenue.street as Point[];
// Direction in which the reservation meets the first street-running rail.
export const approach = sections.at(-1)!.start;
export const stops = Object.entries(avenue.stops) as [string, Point][];

// Sections share their end points. The campus draws the approach and the hill
// draws everything from the museum onward, each with its own station signs.
const museum = sections.findIndex((s) => s.station === "Museum of Fine Arts");
export function reservation(
  part: "campus" | "hill",
  signs: Record<string, number>,
  style: { banner?: number; incline?: number } = {},
): Landmark[] {
  const first = part === "campus" ? 0 : museum;
  const own = part === "campus" ? sections.slice(0, museum) : sections.slice(museum);
  return own.map(({ station, sign, ...section }, i) =>
    lightRail({
      ...section,
      ...style,
      previous: sections[first + i - 1]?.start,
      id: "huntington-" + (first + i),
      name: station ?? "Huntington Avenue",
      incline: i ? undefined : style.incline,
      panel: sign === undefined ? undefined : signs[sign],
      busBike: { width: 3.35 },
      canopy: 0x993e32,
      color: green,
    }),
  );
}
