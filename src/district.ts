import { pathField } from "./path.ts";
import { populateStreets } from "./streets.ts";
import { populateParks } from "./parks.ts";
import { relief } from "./relief.ts";
import { furnish } from "./sites.ts";
import type { backBay } from "./backBay.ts";
import clip, { type MultiPolygon, type Polygon } from "polygon-clipping";
import {
  inside,
  random,
  contains,
  deck,
  tileKey,
  tileSize,
  type Lot,
  type Point,
  type Site,
  type Span,
  type Wall,
} from "./geography.ts";
export const start = { x: -167.2, z: -103, yaw: 0.018, pitch: 0.09 };
export const bounds = [-1308, -1240, 654, 594];
const rows = (data: string) =>
  data
    .split("\n")
    .filter((s) => s && !s.startsWith("#"))
    .map((s) => s.split(/\s+/));
function points(v: number[]) {
  const result: Point[] = [];
  for (let i = 0; i < v.length; i += 2) result.push([v[i], v[i + 1]]);
  return result;
}
export function district({
  blocks,
  lots,
  skyline,
  core,
  streets,
  river,
  fixtures,
  trees,
}: typeof backBay) {
  const walls: Wall[] = [],
    sites: Site[] = [],
    roofs: Lot[] = [],
    spans: Span[] = [];
  const obstacles = new Map<string, Point[][]>();
  const streetRows = rows(streets);
  const rears = new Set(
    streetRows
      .filter(([k]) => k === "rear")
      .map(([, id, x, z]) => id + ":" + Number(x) + "," + Number(z)),
  );
  const entries = new Map<string, Wall>();
  const length = (w: Wall) => Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]);
  for (const [kind, ...args] of rows(blocks)) {
    if (args.length <= 3) {
      const [z, x, radius = 0] = args.map(Number).reverse();
      sites.push({ kind, x, z, radius });
    } else {
      const [id, ...v] = args,
        [top, base, street, ...coords] = v.map(Number),
        [a, b] = points(coords);
      const rear = rears.has(id + ":" + a.join(","));
      const wall = { id, kind, top, base, street: !!street, a, b, rear };
      walls.push(wall);
      const prior = entries.get(id);
      if (street && !rear && !base && length(wall) > 4 && (!prior || length(wall) > length(prior)))
        entries.set(id, wall);
    }
  }
  for (const w of entries.values()) w.entry = true;
  const special = new Set(core.trim().split("\n"));
  for (const [id, height, ...coords] of rows(lots + "\n" + skyline)) {
    const top = Number(height),
      values = coords.map(Number),
      ring = points(values);
    roofs.push({ id, top, ring });
    if (id === "mass" || special.has(id)) {
      ring.forEach((a, i) =>
        walls.push({
          id,
          kind: id === "mass" ? "mass" : "stone",
          top,
          base: 0,
          street: false,
          a,
          b: ring[(i + 1) % ring.length],
        }),
      );
    }
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    for (let x = Math.min(...xs); x <= Math.max(...xs) + tileSize; x += tileSize)
      for (let z = Math.min(...zs); z <= Math.max(...zs) + tileSize; z += tileSize) {
        const key = tileKey(x, z);
        if (!obstacles.has(key)) obstacles.set(key, []);
        obstacles.get(key)!.push(ring);
      }
  }
  const blocked = (x: number, z: number) =>
    obstacles.get(tileKey(x, z))?.some((r) => inside(x, z, r));
  const groves: number[][] = [],
    treeRows: number[][] = [];
  const layers: Record<string, Polygon[]> = {};
  // Waterfront ground includes the distant bank backdrop and has its own
  // grove and shoreline rules. Urban lawn polygons receive park infill.
  for (const [kind, ...args] of [...streetRows, ...rows(river + "\n" + fixtures)]) {
    if (["rear", "wire", "drop", "gapsite", "bay", "pole", "curb"].includes(kind)) continue;
    const v = args.map(Number);
    if (kind === "span" || kind === "ramp") {
      const [width, start, end, ...coords] = v,
        path = points(coords);
      for (let i = 1; i < path.length; i++)
        spans.push({ width, start, end, a: path[i - 1], b: path[i] });
    } else if (kind === "grove") {
      groves.push(v);
    } else if (kind === "row") {
      treeRows.push(v);
    } else if (
      [
        "road",
        "grass",
        "park",
        "cutpark",
        "plaza",
        "shore",
        "path",
        "basin",
        "deck",
        "cutroad",
        "cutpath",
        "cutbasin",
        "cutgrass",
      ].includes(kind)
    ) {
      (layers[kind] ??= []).push([points(v)]);
    }
  }
  const merge = (kind: string): MultiPolygon => {
    const [first, ...rest] = layers[kind] ?? [];
    if (!first) return [];
    return clip.difference(clip.union(first, ...rest), ...(layers["cut" + kind] ?? []));
  };
  const roads = merge("road"),
    water = merge("basin"),
    paths = clip.difference(merge("path"), water, roads),
    decks = merge("deck"),
    publicParks = merge("park"),
    plazas = merge("plaza"),
    parks = clip.difference(merge("grass"), paths, roads, water, decks),
    grass = [...parks, ...clip.difference(merge("shore"), paths, roads, water, decks)];
  const onSurface = (x: number, z: number) =>
    contains(roads, x, z) || contains(paths, x, z) || contains(water, x, z);
  // Preserve inventory points off the walking surface. Inferred rows must
  // also clear intersecting streets and cross paths.
  for (let i = sites.length - 1; i >= 0; i--) {
    const { x, z } = sites[i];
    if (onSurface(x, z)) sites.splice(i, 1);
  }
  for (const [x, lo, hi, step, radius] of treeRows)
    for (let z = lo; z <= hi; z += step)
      if (
        contains(grass, x, z) &&
        !blocked(x, z) &&
        !sites.some((s) => Math.hypot(x - s.x, z - s.z) < 2)
      )
        sites.push({ kind: "tree", x, z, radius });
  // Inferred Esplanade trees stay on grass, clear of paths, decks and the river.
  for (const [left, lo, right, hi, step] of groves) {
    const rand = random("Esplanade grove");
    for (let u = left; u < right; u += step)
      for (let v = lo; v < hi; v += step) {
        const x = u + rand() * step,
          z = v + rand() * step;
        if (contains(grass, x, z) && deck(spans, x, z) === undefined && !blocked(x, z))
          sites.push({ kind: "tree", x, z, radius: 2.3 + rand() * 1.5 });
      }
  }
  for (const [, u, v, d] of rows(trees)) {
    const x = Number(u),
      z = Number(v);
    if (
      !blocked(x, z) &&
      !onSurface(x, z) &&
      !sites.some((s) => s.kind === "tree" && Math.hypot(s.x - x, s.z - z) < 2)
    )
      sites.push({ kind: "tree", x, z, radius: Math.min(5, 2 + Number(d) * 0.11) });
  }
  const clearGround = (x: number, z: number) =>
    x >= bounds[0] &&
    x <= bounds[2] &&
    z >= bounds[1] &&
    z <= bounds[3] &&
    !blocked(x, z) &&
    !contains(roads, x, z) &&
    deck(spans, x, z) === undefined;
  const access = (x: number, z: number) =>
    clearGround(x, z) &&
    (contains(paths, x, z) ||
      (contains(plazas, x, z) &&
        !contains(grass, x, z) &&
        !contains(water, x, z) &&
        !contains(decks, x, z)));
  furnish(sites, roads, grass, paths, water, spans, rows(fixtures), blocked, clearGround, access);

  const axes = rows(fixtures).map(([type, u, w, name]) => ({ type, u: +u, w: +w, name }));
  const avenues = axes.filter((a) => a.type === "avenue"),
    crosses = axes.filter((a) => a.type === "cross");
  const corners: Point[] = [];
  for (const a of avenues)
    for (const b of crosses)
      for (const i of [-1, 1])
        for (const j of [-1, 1]) corners.push([a.u + i * (a.w + 1.65), b.u + j * (b.w + 1.65)]);
  function ramp(x: number, z: number) {
    for (const [a, b] of corners) {
      const d = Math.max(Math.abs(x - a), Math.abs(z - b));
      if (d < 2.45) return -0.127 * Math.min(1, (2.45 - d) / 1.25);
    }
    return 0;
  }
  for (const site of sites)
    if (site.kind === "rack" && ramp(site.x, site.z) < 0) {
      const dir = Math.sign(
        site.z -
          crosses.reduce((a, b) => (Math.abs(site.z - b.u) < Math.abs(site.z - a.u) ? b : a)).u,
      );
      for (const d of [5, 7, 9, 11]) {
        const z = site.z + dir * d;
        if (
          !blocked(site.x, z) &&
          !ramp(site.x, z) &&
          !onSurface(site.x, z) &&
          !sites.some((s) => Math.hypot(site.x - s.x, z - s.z) < 1.1)
        ) {
          site.z = z;
          break;
        }
      }
    }
  for (const [i, a] of avenues.entries())
    for (const [j, b] of crosses.entries()) {
      if (!contains(roads, a.u, b.u)) continue;
      for (const [sx, sz] of [
        [-1, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
      ]) {
        const x = a.u + sx * (a.w + 1),
          z = b.u + sz * (b.w + 4.35);
        if (
          blocked(x, z) ||
          onSurface(x, z) ||
          sites.some((s) => Math.hypot(x - s.x, z - s.z) < 1.12)
        )
          continue;
        sites.push({
          kind: "junction",
          labels: [i, avenues.length + j],
          x,
          z,
          radius: 0,
          angle: sx > 0 ? Math.PI : 0,
        });
        break;
      }
    }
  function roadLevel(x: number) {
    for (const a of avenues) {
      const d = Math.abs(x - a.u);
      if (d < a.w + 1) return -0.14 - 0.022 * Math.min(d / a.w, a.w + 1 - d);
    }
    return -0.14;
  }
  if (parks.length)
    populateParks(parks, sites, (x, z) => clearGround(x, z) && !ramp(x, z), access, publicParks);
  const { sidewalks, cables } = populateStreets(
    streetRows,
    sites,
    rows(fixtures),
    spans,
    bounds,
    grass,
    onSurface,
    blocked,
  );
  for (const site of sites) if (site.kind === "tree") site.lawn = contains(grass, site.x, site.z);
  const terrain = relief(grass, sites, spans);
  const pavement = pathField(paths);
  function floor(x: number, z: number, previous?: number) {
    if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3] || blocked(x, z)) return;
    const y = deck(spans, x, z, previous);
    if (y !== undefined) return y;
    if (contains(water, x, z)) return;
    return contains(roads, x, z)
      ? roadLevel(x)
      : ramp(x, z) + Math.max(terrain.elevation(x, z), pavement.elevation(x, z));
  }
  return {
    walls,
    sidewalks,
    cables,
    sites,
    roofs,
    roads,
    water,
    grass,
    publicParks,
    plazas,
    paths,
    avenues,
    crosses,
    corners,
    ramp,
    roadLevel,
    spans,
    floor,
    terrain,
    pavement,
    extent: [-1600, -1400, 740, 740],
  };
}
export type District = ReturnType<typeof district>;
