import { fitsEdge, type Check } from "./parks.ts";
import type { MultiPolygon } from "polygon-clipping";
import {
  indexSite,
  tileKey,
  tileSize,
  contains,
  deck,
  random,
  type Site,
  type Span,
} from "./geography.ts";

// Intersect a transect with the compiled polygon boundaries, retaining the
// local tangent. Holes (including the river islands) contribute both edges.
function edges(shape: MultiPolygon, z: number) {
  const cuts = [];
  for (const rings of shape)
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const [x, a] = ring[i - 1],
          [y, b] = ring[i];
        if (a > z !== b > z)
          cuts.push({ x: x + ((y - x) * (z - a)) / (b - a), angle: Math.atan((y - x) / (b - a)) });
      }
  return cuts.sort((a, b) => a.x - b.x);
}
export function furnish(
  sites: Site[],
  roads: MultiPolygon,
  grass: MultiPolygon,
  paths: MultiPolygon,
  water: MultiPolygon,
  spans: Span[],
  rules: string[][],
  blocked: (x: number, z: number) => boolean | undefined,
) {
  const records = (key: string) =>
    rules.filter(([k]) => k === key).map(([, ...args]) => args.map(Number));
  const edgesToFurnish = records("parkedge");
  const open = (x: number, z: number, r: number) =>
    !blocked(x, z) &&
    deck(spans, x, z) === undefined &&
    !sites.some((s) => Math.abs(s.x - x) < r && Math.abs(s.z - z) < r);
  function add(kind: string, x: number, z: number, angle = 0, radius = 0) {
    sites.push({ kind, x, z, angle, radius });
  }
  for (const [l, r, from, to] of records("fence")) {
    let previous: number | undefined;
    for (let z = from; z < to; z += 3) {
      const edge = edges(roads, z).find((e) => e.x >= l && e.x <= r);
      const x = edge ? edge.x - 1.2 : undefined;
      if (x === undefined || !contains(grass, x, z) || deck(spans, x, z) !== undefined) {
        previous = undefined;
        continue;
      }
      if (
        previous !== undefined &&
        Math.abs(previous - x) < 1.8 &&
        contains(grass, (x + previous) / 2, z - 1.5)
      )
        add("fence", previous, z - 3, Math.atan2(x - previous, 3), Math.hypot(x - previous, 3));
      previous = x;
    }
  }
  for (const [x0, x1, z0, z1, step, back, size] of records("bank"))
    for (let z = z0; z < z1; z += step) {
      const edge = edges(water, z).find((e) => e.x > x0 && e.x < x1 + 165);
      if (edge) {
        const rand = random("bank" + z);
        for (let i = 0; i < 3; i++) {
          const v = z + rand() * step,
            u = edge.x - back - rand() * 7;
          if (!contains(water, u, v) && !blocked(u, v))
            add("tree", u, v, 0, size * (0.74 + rand() * 1.36));
        }
      }
    }
  for (const [left, lo, right, hi, , interval] of edgesToFurnish)
    for (let z = lo; z < hi; z += interval) {
      for (const { x, angle } of edges(water, z)) {
        if (x < left || x > right || Math.sin(z * 0.123 + x * 0.12) < 0.16 || !open(x, z, 2.6))
          continue;
        const u = x + (contains(water, x + 0.45, z) ? -0.56 : 0.56);
        if (contains(grass, u, z)) add("reeds", u, z, angle, 0.85 + 0.52 * random("reed:" + z)());
      }
    }
  for (const [x, z] of records("thicket")) if (open(x, z, 1)) add("shrub", x, z, 0, 1.45);
  for (const [x, z, angle] of records("boat")) if (contains(water, x, z)) add("boat", x, z, angle);
}

// Reserve observed locations before park and curb infill. Never move a point
// across a path to make it fit. A bench needs both a pad and a facing walk.
export function mappedFurniture(
  sites: Site[],
  records: string[][],
  paths: MultiPolygon,
  clear: Check,
  access: Check,
  onRoad: Check,
  onGrass: Check,
  onPath: Check,
  rules: string[][],
) {
  const edgesToFurnish = rules
    .filter(([k]) => k === "parkedge")
    .map(([, ...values]) => values.map(Number));
  const cells = new Map<string, Site[]>();
  for (const site of sites) indexSite(cells, site);
  function crowded(kind: string, x: number, z: number) {
    for (const u of [-tileSize, 0, tileSize])
      for (const v of [-tileSize, 0, tileSize]) {
        for (const s of cells.get(tileKey(x + u, z + v)) ?? []) {
          const gap =
            kind === "globe" && (s.kind === "globe" || s.kind === "lamp")
              ? 13
              : kind === s.kind
                ? kind === "hydrant"
                  ? 12
                  : 4
                : s.kind === "tree" || s.kind === "bench" || kind === "bench"
                  ? 2.5
                  : 1.7;
          if ((x - s.x) ** 2 + (z - s.z) ** 2 < gap * gap) return true;
        }
      }
    return false;
  }
  for (const [record, a, b, kind] of records) {
    if (record !== "fixture") continue;
    const x = +a,
      z = +b;
    if (onPath(x, z) || !clear(x, z) || crowded(kind, x, z)) continue;
    const seat = kind === "bench";
    if (seat && !onGrass(x, z)) continue;
    if (
      kind === "bin" &&
      edgesToFurnish.some(
        ([l, lo, r, hi, step, , gap = 2 * step]) =>
          x >= l &&
          x <= r &&
          z >= lo &&
          z <= hi &&
          sites.some((s) => s.kind === "bin" && Math.hypot(s.x - x, s.z - z) < gap),
      )
    )
      continue;
    let angle: number | undefined;
    for (const distance of seat ? [2] : [1, 2, 3.5]) {
      for (let i = 0; i < 16; i++) {
        const t = (i * Math.PI) / 8,
          u = x + distance * Math.cos(t),
          v = z - distance * Math.sin(t);
        if (
          seat
            ? access(u, v) && fitsEdge(x, z, t, onGrass, clear, access)
            : onRoad(u, v) || (kind !== "hydrant" && access(u, v))
        ) {
          angle = t;
          break;
        }
      }
      if (angle !== undefined) break;
    }
    if (angle === undefined) continue;
    const r = kind === "rack" ? 0.8 : 0.32;
    if (!seat && (!clear(x + r, z) || !clear(x - r, z) || !clear(x, z + r) || !clear(x, z - r)))
      continue;
    const site = { kind, x, z, angle, radius: 0, mapped: true };
    sites.push(site);
    indexSite(cells, site);
  }

  for (const [left, lo, right, hi, spacing, , binGap = spacing * 2] of edgesToFurnish)
    for (let z = lo + spacing * 0.37; z < hi; z += spacing * 0.5) {
      const row = Math.round(((z - lo) * 2) / spacing);
      for (const [i, cut] of edges(paths, z).entries()) {
        if (cut.x < left || cut.x > right || Math.abs(cut.angle) > 1.1) continue;
        const d = i % 2 ? 1 : -1,
          x = cut.x + (d * 1.32) / Math.cos(cut.angle);
        if (
          sites.some((s) => Math.abs(s.x - x) < 2.1 && Math.abs(s.z - z) < 2.1) ||
          ![-1.25, 0, 1.25].every((u) =>
            onGrass(x + u * Math.sin(cut.angle), z + u * Math.cos(cut.angle)),
          )
        )
          continue;
        const angle = cut.angle + (d < 0 ? 0 : Math.PI);
        const kind = (i + row) % 3 === 0 ? "globe" : (i + row) % 5 === 0 ? "bin" : "bench";
        if (
          kind === "bin" &&
          sites.some((s) => s.kind === "bin" && Math.hypot(s.x - x, s.z - z) < binGap)
        )
          continue;
        if (
          kind === "bench" &&
          sites.some((s) => s.kind === "bench" && Math.hypot(s.x - x, s.z - z) < spacing * 0.64)
        )
          continue;
        if (
          kind === "globe" &&
          sites.some((s) => s.mapped && s.kind === "globe" && Math.hypot(s.x - x, s.z - z) < 13)
        )
          continue;
        if (fitsEdge(x, z, angle, onGrass, clear, access))
          sites.push({ kind, x, z, angle, radius: 0 });
      }
    }
}
