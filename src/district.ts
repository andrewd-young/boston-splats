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
      const wall = { id, kind, top, base, street: !!street, a, b };
      walls.push(wall);
      const prior = entries.get(id);
      if (street && !base && length(wall) > 4 && (!prior || length(wall) > length(prior)))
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
  const groves: number[][] = [];
  const layers: Record<string, Polygon[]> = {};
  for (const [kind, ...args] of rows(streets + "\n" + river + "\n" + fixtures)) {
    const v = args.map(Number);
    if (kind === "span" || kind === "ramp") {
      const [width, start, end, ...coords] = v,
        path = points(coords);
      for (let i = 1; i < path.length; i++)
        spans.push({ width, start, end, a: path[i - 1], b: path[i] });
    } else if (kind === "grove") {
      groves.push(v);
    } else if (kind === "row") {
      const [x, lo, hi, step, radius] = v;
      if (radius) for (let z = lo; z <= hi; z += step) sites.push({ kind: "tree", x, z, radius });
    } else if (
      ["road", "grass", "path", "basin", "deck", "cutroad", "cutpath", "cutbasin"].includes(kind)
    ) {
      (layers[kind] ??= []).push([points(v)]);
    }
  }
  const merge = (kind: string): MultiPolygon => {
    const [first, ...rest] = layers[kind];
    return clip.difference(clip.union(first, ...rest), ...(layers["cut" + kind] ?? []));
  };
  const roads = merge("road"),
    water = merge("basin"),
    grass = clip.difference(merge("grass"), merge("path"), roads, water, merge("deck"));
  // Inferred Esplanade trees stay on grass, clear of paths, decks and the river.
  for (const [left, lo, right, hi, step] of groves) {
    const rand = random("Esplanade grove");
    for (let u = left; u < right; u += step)
      for (let v = lo; v < hi; v += step) {
        const x = u + rand() * step,
          z = v + rand() * step;
        if (contains(grass, x, z) && deck(spans, x, z, 0) === undefined && !blocked(x, z))
          sites.push({ kind: "tree", x, z, radius: 2.3 + rand() * 1.5 });
      }
  }
  for (const [, u, v, d] of rows(trees)) {
    const x = Number(u),
      z = Number(v);
    if (
      !blocked(x, z) &&
      !contains(roads, x, z) &&
      !sites.some((s) => s.kind === "tree" && Math.hypot(s.x - x, s.z - z) < 2)
    )
      sites.push({ kind: "tree", x, z, radius: Math.min(5, 2 + Number(d) * 0.11) });
  }
  for (const site of sites) if (site.kind === "tree") site.lawn = contains(grass, site.x, site.z);
  function floor(x: number, z: number, previous?: number) {
    if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3] || blocked(x, z)) return;
    const y = deck(spans, x, z, previous);
    if (y !== undefined) return y;
    if (contains(water, x, z)) return;
    return contains(roads, x, z) ? -0.14 : 0;
  }
  return {
    walls,
    sites,
    roofs,
    roads,
    water,
    grass,
    spans,
    floor,
    extent: [-1600, -1400, 740, 740],
  };
}
export type District = ReturnType<typeof district>;
