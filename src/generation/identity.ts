import type { Wall } from "./geography.ts";

export type BuildingIdentity = {
  mansard?: boolean;
  // Sloped roofs other than a mansard, which belongs to the street wall.
  pitch?: "G" | "H" | "L";
  use?: "home" | "office";
  era?: "early" | "later";
  finish?: "brick" | "stone" | "concrete" | "precast" | "glazing" | "masonry";
  year?: number;
  row?: "middle" | "end";
  trade?: "mixed" | "retail";
  levels?: number;
  number?: number;
};

// All fragments of a building share one record, including its rear walls.
// Missing fields retain the neighborhood choice. A flat roof is explicit.
export function identifyBuildings(
  walls: Wall[],
  records: string,
  details: string[][] = [],
  clear?: (x: number, z: number) => boolean,
) {
  const buildings = new Map<string, BuildingIdentity>();
  for (const line of records.trim().split("\n")) {
    const [id, roof, use, era, finish, year, row, trade] = line.split(" ");
    if (!id) continue;
    buildings.set(id, {
      mansard: roof === "-" ? undefined : roof === "M",
      pitch: roof === "G" || roof === "H" || roof === "L" ? roof : undefined,
      year: +year > 1700 ? +year : undefined,
      row: row === "middle" || row === "end" ? row : undefined,
      trade: trade === "mixed" || trade === "retail" ? trade : undefined,
      use: trade === "mixed" ? "home" : use === "home" || use === "office" ? use : undefined,
      era: era === "early" || era === "later" ? era : undefined,
      finish:
        finish === "brick" ||
        finish === "stone" ||
        finish === "concrete" ||
        finish === "precast" ||
        finish === "glazing" ||
        finish === "masonry"
          ? finish
          : undefined,
    });
  }
  const doors = new Map<string, { x: number; z: number; distance: number; wall?: Wall }>();
  for (const [kind, id, levels, number, x, z] of details) {
    if (kind !== "building") continue;
    const identity = buildings.get(id) ?? {};
    if (+levels > 0) identity.levels = +levels;
    if (+number > 0) identity.number = +number;
    buildings.set(id, identity);
    if (x !== "-") doors.set(id, { x: +x, z: +z, distance: 2 });
  }
  for (const wall of walls) {
    const identity = buildings.get(wall.id);
    if (!identity || wall.style?.draw) continue;
    wall.identity = identity;
    const door = doors.get(wall.id);
    if (!door || wall.base || !wall.street || wall.rear || wall.kind === "mass") continue;
    const [x, z] = wall.a,
      dx = wall.b[0] - x,
      dz = wall.b[1] - z;
    const length = Math.hypot(dx, dz);
    if (length < 4) continue;
    const t = ((door.x - x) * dx + (door.z - z) * dz) / (length * length);
    if (t < 0 || t > 1) continue;
    const a = x + t * dx,
      b = z + t * dz,
      distance = Math.hypot(door.x - a, door.z - b);
    if (
      distance >= door.distance ||
      (clear && !clear(a + (0.8 * dz) / length, b - (0.8 * dx) / length))
    )
      continue;
    if (door.wall) delete door.wall.entryAt;
    door.wall = wall;
    door.distance = distance;
    wall.entryAt = t;
  }
  for (const wall of walls) {
    const chosen = doors.get(wall.id)?.wall;
    if (chosen && wall.identity) wall.entry = wall === chosen;
  }
}
