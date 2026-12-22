import {
  random,
  contains,
  deck,
  tileKey,
  tileSize,
  type Site,
  type Span,
  type Point,
} from "./geography.ts";
import type { MultiPolygon } from "polygon-clipping";

export type Sidewalk = { x: number; z: number; angle: number; depth: number };
export type Cable = { a: Point; b: Point; drop: boolean };

export function populateStreets(
  rows: string[][],
  sites: Site[],
  rules: string[][],
  spans: Span[],
  bounds: number[],
  grass: MultiPolygon,
  onSurface: (x: number, z: number) => boolean,
  blocked: (x: number, z: number) => boolean | undefined,
  crossing?: (x: number, z: number) => boolean,
  reserved?: Set<string>,
) {
  const records = (key: string) =>
    rules.filter(([k]) => k === key).map(([, ...args]) => args.map(Number));
  const [fill, inset, alleyFill] = records("parking")[0] ?? [0, 0, 0],
    gaps = records("gap");
  const infill = records("infill")[0] ?? [Infinity, 0, 0];
  const avenueInfill = records("avenueInfill")[0] ?? infill;
  const avenues = records("avenue");
  const [chance = 0] = records("curb")[0] ?? [];
  const sidewalks: Sidewalk[] = [],
    cables: Cable[] = [];
  const cells = new Map<string, Site[]>();
  function index(s: Site) {
    const key = tileKey(s.x, s.z);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(s);
  }
  function add(s: Site) {
    sites.push(s);
    index(s);
  }
  sites.forEach(index);
  function clear(x: number, z: number, r: number, kind?: string) {
    if (blocked(x, z) || deck(spans, x, z) !== undefined) return false;
    for (const a of [-tileSize, 0, tileSize])
      for (const b of [-tileSize, 0, tileSize]) {
        if (
          cells
            .get(tileKey(x + a, z + b))
            ?.some((s) => (!kind || kind === s.kind) && (s.x - x) ** 2 + (s.z - z) ** 2 < r * r)
        )
          return false;
      }
    return true;
  }
  function park(id: string, x: number, z: number, angle: number, bay: boolean) {
    if (x < bounds[0] + 2.7 || x > bounds[2] - 2.7 || z < bounds[1] + 2.7 || z > bounds[3] - 2.7)
      return;
    const occupancy = bay ? alleyFill : fill;
    if (
      !occupancy ||
      !onSurface(x, z) ||
      crossing?.(x, z) ||
      random("parking:" + id)() > occupancy ||
      !clear(x, z, bay ? 2.66 : 5.3, "car") ||
      gaps.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)
    )
      return;
    add({ kind: "car", x, z, angle, radius: 0 });
  }
  const poles = new Set<string>();
  const gapsites: string[][] = [];
  for (const [kind, id, ...fields] of rows) {
    if (kind === "gapsite") {
      gapsites.push([id, ...fields]);
      continue;
    }
    if (kind === "wire" || kind === "drop") {
      const [x, z, u, v] = [id, ...fields].map(Number);
      cables.push({ a: [x, z], b: [u, v], drop: kind === "drop" });
    } else if (kind === "pole") {
      const [x, z] = fields.map(Number);
      if (onSurface(x, z)) continue;
      poles.add([x, z].join());
      add({ kind, x, z, angle: +id, radius: 0 });
    } else if (kind === "bay") {
      const [angle, count, x, z] = fields.map(Number);
      const reverse = count === 2 && random("reverse:" + id)() < 0.61;
      park(id, x, z, angle + (reverse ? Math.PI : 0), true);
    } else if (kind === "curb") {
      const [yaw, side, flow, depth, x, z] = fields.map(Number);
      const nx = -side * Math.cos(yaw),
        nz = -side * Math.sin(yaw);
      const segment = id.slice(0, id.indexOf(":")).replace(/^fw/, "");
      if (!reserved?.has(segment + ":" + side))
        park(id, x - nx * inset, z - nz * inset, yaw + ((flow || side) < 0 ? Math.PI : 0), false);
      if (depth < 1.2) continue;
      const angle = Math.atan2(nx, -nz);
      // Match the slot's tangent as well as its distance to a configured
      // curb, so crossings keep the side street's planting interval.
      const along =
        Math.abs(nx) > 0.94 &&
        avenues.some(([axis, width]) => Math.abs(x - axis - width * nx) < 1.2);
      const [gap, setback, radius, treeChance = 0.44] = along ? avenueInfill : infill;
      const u = x + nx * setback,
        v = z + nz * setback;
      if (contains(grass, u, v) || onSurface(u, v)) continue;
      sidewalks.push({ x, z, angle, depth });
      const rand = random("sidewalk:" + id);
      if (
        radius > 0 &&
        depth >= 3.6 &&
        rand() < treeChance &&
        clear(u, v, 1.85) &&
        clear(u, v, gap, "tree")
      )
        add({ kind: "tree", x: u, z: v, radius });
      else if (depth >= 2.8 && rand() < chance) {
        const a = x + nx * 0.84,
          b = z + nz * 0.84;
        if (!onSurface(a, b) && !contains(grass, a, b) && clear(a, b, 1.8))
          add({
            kind: ["meter", "hydrant", "post", "rack"][Math.floor(rand() * 4)],
            x: a,
            z: b,
            radius: 0,
            angle: Math.PI / 2 - angle,
          });
      }
    }
  }
  for (const [id, away, ...args] of gapsites) {
    // Older snapshots have only coordinates and no surveyed lane tangent.
    const [x, z] = args.slice(-2).map(Number);
    const yaw = args.length === 3 ? Number(args[0]) : undefined;
    if (!clear(x, z, 1.58) || contains(grass, x, z) || onSurface(x, z)) continue;
    const rand = random("access:" + id);
    if (+away && rand() < 0.39 && clear(x, z, 12, "tree"))
      add({ kind: "tree", x, z, radius: 2.35 + 1.16 * rand() });
    else if (yaw !== undefined && +away && rand() < 0.54 && clear(x, z, 1.9)) {
      const angle = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      if (
        [-1, 1].every((s) => !onSurface(x + s * dx, z + s * dz) && !blocked(x + s * dx, z + s * dz))
      )
        add({ kind: "stockade", x, z, angle, radius: 1 });
    } else if (rand() < 0.24 && clear(x, z, 12, "bin")) add({ kind: "bin", x, z, radius: 0 });
  }
  // Large divided streets do not produce parking slots. Fill the two
  // outer walks only after indexing inventory and ordinary curb fixtures.
  function place(site: Site, spacing = 6) {
    const { x, z, angle = 0, kind } = site;
    const tree = kind === "tree",
      lamp = kind === "globe";
    if (
      x < bounds[0] ||
      x > bounds[2] ||
      z < bounds[1] ||
      z > bounds[3] ||
      crossing?.(x, z) ||
      !clear(x, z, tree ? 2.6 : 1.65) ||
      (kind === "signal" &&
        (!clear(x, z, 12, "signal") || !clear(x, z, 4, "tree") || !clear(x, z, 10, "junction"))) ||
      (tree && (!clear(x, z, spacing, "tree") || !clear(x, z, 5.5, "signal"))) ||
      (lamp && (!clear(x, z, 16, "globe") || !clear(x, z, 16, "lamp")))
    )
      return false;
    // Check the pit corners and preserve a walk behind the fixture.
    const dx = Math.sin(angle),
      dz = Math.cos(angle),
      r = tree ? 0.75 : 0.32;
    for (const u of [0, r, -r, -r - 1.45])
      for (const d of [-r, 0, r]) {
        const a = x + dx * u + dz * d,
          b = z + dz * u - dx * d;
        if (onSurface(a, b) || blocked(a, b) || contains(grass, a, b)) return false;
      }
    add(site);
    return true;
  }
  return {
    place,
    sidewalks,
    cables: cables.filter(({ a, b, drop }) => poles.has(a.join()) && (drop || poles.has(b.join()))),
  };
}
