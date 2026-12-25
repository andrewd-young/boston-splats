import { mkdirSync, writeFileSync } from "node:fs";
import { city } from "./city.ts";

// The resolved city ground, saved for the crown compiler. Trunks stay off the
// solid layers. Surveyed trees, planned rows and the hillside trees keep their positions.
// Leave out the last crowns, which would block their own replacements. `bare` also
// leaves out the paved lots and saves its own file for `paved.py lay`.
const bare = process.argv[2] === "bare",
  map = bare ? city("", "") : city("");
const trees = map.sites.filter((s) => s.kind === "tree");
const flat = (sites: typeof trees) => sites.map((s) => [s.x, s.z]);
mkdirSync("target", { recursive: true });
writeFileSync(
  `target/ground${bare ? "-bare" : ""}.json`,
  JSON.stringify({
    coverage: map.profile.coverage,
    grass: map.grass,
    parks: map.publicParks,
    roads: map.roads,
    walks: [...map.paths, ...map.walkways],
    water: map.water,
    parking: map.parking,
    pitches: map.turf,
    roofs: map.roofs.map((r) => [r.ring]),
    spans: map.spans.map((s) => [s.a, s.b, s.width]),
    doors: map.walls.flatMap(({ a, b, entryAt: t }) =>
      t === undefined ? [] : [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]],
    ),
    surveyed: flat(trees.filter((s) => s.mapped)),
    designed: flat(trees.filter((s) => s.designed && !s.mapped)),
    planted: flat(trees.filter((s) => s.crown && !s.mapped && !s.designed)),
    slabs: map.inventory.known,
    // Stoops, shopfronts and rear steps need clear ground.
    landings: map.walls
      .filter((w) => (w.rear || w.entry || w.shop) && !w.tight)
      .map(({ a, b, rear }) => {
        const depth = (rear ? 1.65 : 4.5) / Math.hypot(b[0] - a[0], b[1] - a[1]),
          u = depth * (b[1] - a[1]),
          v = -depth * (b[0] - a[0]);
        return [[a, b, [b[0] + u, b[1] + v], [a[0] + u, a[1] + v]]];
      }),
    fixtures: flat(
      map.sites.filter((s) => !["car", "stall", "tree", "shrub", "crosswalk"].includes(s.kind)),
    ),
    fences: map.sites
      .filter((s) => ["fence", "wirepanel", "yardFence", "lotWall"].includes(s.kind))
      .map(({ x, z, angle = 0, radius }) => [
        [x, z],
        [x + radius * Math.sin(angle), z + radius * Math.cos(angle)],
      ]),
  }),
);
