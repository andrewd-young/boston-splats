import { district, type District } from "../../src/generation/district.ts";
import { bodyRadius } from "../../src/generation/contacts.ts";
import { grade, seed, tileKey, type Point } from "../../src/generation/geography.ts";
import { city } from "../../src/neighborhoods/index.ts";

export type Mark = { x: number; z: number; kind: string; radius: number; angle?: number };
export type Line = { a: Point; b: Point };
export type Snapshot = {
  bounds: District["profile"]["bounds"];
  seconds: number;
  areas: Record<string, Point[][][]>;
  lines: Record<string, Line[]>;
  sites: Mark[];
  rejected: Mark[];
  roofs: Point[][];
};
export type Pick = { type: "site" | "rejected" | "roof" | "wall"; index: number };
export type Request =
  | { type: "inspect"; x: number; z: number; pick?: Pick }
  | { type: "sample"; id: number; x: number; z: number; step: number; rows: number; cols: number };
export type Reply =
  | { type: "ready"; snapshot: Snapshot }
  | { type: "failed"; message: string }
  | { type: "details"; sections: [title: string, body: string][] }
  | { type: "samples"; id: number; heights: Float32Array };

const reply = (message: Reply) => self.postMessage(message);
let map: District;
let rejected: Mark[] = [];

const line = ({ a, b }: Line): Line => ({ a, b });
function snapshot(details: string, seconds: number): Snapshot {
  // A placed fixture keeps its survey point, even if it moved to clear ground.
  const key = (x: number, z: number) => x + "," + z;
  const placed = new Set(
    map.sites.filter((s) => s.mapped).map((s) => key(...(s.surveyed ?? [s.x, s.z]))),
  );
  rejected = details
    .split("\n")
    .map((row) => row.split(" "))
    .filter(([record, x, z]) => record === "fixture" && !placed.has(key(+x, +z)))
    .map(([, x, z, kind]) => ({ kind, x: +x, z: +z, radius: 0 }));
  return {
    bounds: map.profile.bounds,
    seconds,
    areas: {
      water: map.water,
      grass: map.grass,
      parking: map.parking,
      road: map.roads,
      walkway: map.walkways,
      path: map.paths,
      pitch: map.pitches.map((p) => [p.ring]),
    },
    lines: {
      wall: map.facades.map(line),
      bridge: map.spans.map(line),
      crosswalk: map.crosswalks.map(([a, b]) => ({ a, b })),
      cable: map.cables.map(line),
    },
    sites: map.sites.map(({ x, z, kind, radius, angle }) => ({ x, z, kind, radius, angle })),
    rejected,
    roofs: map.roofs.map((r) => r.ring),
  };
}

const print = (value: unknown) =>
  JSON.stringify(
    value,
    (_, v) =>
      typeof v === "function"
        ? "ƒ"
        : typeof v === "number"
          ? Number.isFinite(v)
            ? +v.toFixed(3)
            : String(v)
          : v,
    2,
  );

function inspect(x: number, z: number, pick?: Pick) {
  const sections: [string, string][] = [];
  if (pick) {
    const { type, index } = pick;
    if (type === "site") {
      const site = map.sites[index];
      sections.push([(site.mapped ? "Surveyed " : "Generated ") + site.kind, print(site)]);
      ({ x, z } = site);
    } else if (type === "rejected") {
      const candidate = rejected[index];
      ({ x, z } = candidate);
      const near = map.sites
        .map((s) => ({ kind: s.kind, metres: Math.hypot(s.x - x, s.z - z), mapped: !!s.mapped }))
        .filter((s) => s.metres < 13)
        .sort((a, b) => a.metres - b.metres)
        .slice(0, 6);
      sections.push(
        ["Survey " + candidate.kind + ", not placed", print({ x, z })],
        ["Finished sites within 13 m", near.length ? print(near) : "None"],
      );
    } else {
      const item = type === "roof" ? map.roofs[index] : map.facades[index];
      sections.push([
        (type === "roof" ? "Roof " : "Wall ") + item.id,
        print({ ...item, seed: seed(item.id) }),
      ]);
    }
  }
  const floor = map.floor(x, z);
  sections.push([
    "Ground here",
    print({
      x,
      z,
      tile: tileKey(x, z),
      elevation: grade(x, z),
      floorAboveGrade: floor ?? "no support",
      walkable: map.walkFloor(x, z, undefined, bodyRadius) !== undefined,
      insideBuilding: !!map.blocked(x, z),
      onRoad: map.onRoad(x, z),
      onPath: map.onPath(x, z),
      onGrass: map.onGrass(x, z),
      onParking: map.onParking(x, z),
      inWater: map.inWater(x, z),
    }),
  ]);
  reply({ type: "details", sections });
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === "inspect") return inspect(data.x, data.z, data.pick);
  const { id, x, z, step, rows, cols } = data;
  const heights = new Float32Array(rows * cols);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const u = x + (i + 0.5) * step,
        v = z + (j + 0.5) * step,
        y = map.walkFloor(u, v, undefined, bodyRadius);
      heights[i * cols + j] = y === undefined ? NaN : y + grade(u, v);
    }
  reply({ type: "samples", id, heights });
};

try {
  const data = await city.load();
  const start = performance.now();
  map = district(data, city.profile);
  reply({
    type: "ready",
    snapshot: snapshot(data.details, (performance.now() - start) / 1000),
  });
} catch (error) {
  reply({ type: "failed", message: error instanceof Error ? error.message : String(error) });
}
