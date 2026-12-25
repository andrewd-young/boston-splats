import { fitsEdge, type Check } from "./parks.ts";
import type { MultiPolygon } from "polygon-clipping";
import {
  indexSite,
  tileKey,
  tileSize,
  contains,
  deck,
  random,
  surfaceTest,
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

// Usual gap between neighboring street lamps, on either side of a road.
const lampSpacing = 16;
const isLamp = (kind: string) => kind === "globe" || kind === "lamp";

// Reserve observed locations before park and curb infill. Inferred sites give
// way to them. A point just inside an approximate road or path edge moves to
// the nearest clear ground and keeps its source position in `surveyed`.
export function mappedFurniture(
  sites: Site[],
  records: string[][],
  paths: MultiPolygon,
  clear: Check,
  access: Check,
  onRoad: Check,
  onGrass: Check,
  inferred: ReadonlySet<Site>,
  rules: string[][],
) {
  const edgesToFurnish = rules
    .filter(([k]) => k === "parkedge")
    .map(([, ...values]) => values.map(Number));
  const onTrail = surfaceTest(paths);
  const open = (x: number, z: number) => clear(x, z) && !onTrail(x, z);
  const cells = new Map<string, Site[]>();
  for (const site of sites) indexSite(cells, site);
  function* around(x: number, z: number) {
    for (const u of [-tileSize, 0, tileSize])
      for (const v of [-tileSize, 0, tileSize])
        for (const site of cells.get(tileKey(x + u, z + v)) ?? [])
          yield { site, distance: Math.hypot(x - site.x, z - site.z) };
  }
  function crowded(kind: string, x: number, z: number) {
    for (const { site: s, distance } of around(x, z)) {
      if (inferred.has(s)) continue;
      const same = kind === s.kind || (isLamp(kind) && isLamp(s.kind));
      // An authored lamp may stand a little off the point it represents.
      const gap = same
        ? isLamp(kind) && !s.mapped
          ? 4
          : kind === "bench"
            ? 2.5
            : 1.5
        : kind === "bench" || s.kind === "bench"
          ? 1.4
          : 0.9;
      if (distance < gap) return true;
    }
    return false;
  }
  // Prefer a seat facing a walk with its back to something else. A real bench
  // only needs room for its pad and someone's legs.
  const walks = [1.55, 2.25, 3.5, 5, 7];
  function seatAngle(x: number, z: number) {
    let best = -1,
      angle: number | undefined;
    for (let i = 0; i < 16; i++) {
      const t = (i * Math.PI) / 8,
        c = Math.cos(t),
        s = Math.sin(t);
      const at = (test: Check, across: number, ahead: number) =>
        test(x + across * s + ahead * c, z + across * c - ahead * s);
      if (![-1.17, 0, 1.17].every((u) => [-0.77, 0, 0.77].every((v) => at(open, u, v)))) continue;
      if (!at(clear, 0, 1.4)) continue;
      const reach = walks.findIndex((d) => at(access, 0, d));
      const score =
        (fitsEdge(x, z, t, onGrass, clear, access) ? 8 : 0) +
        // Turn toward the closest walk, even across a strip of lawn.
        (reach < 0 ? 0 : 2 * (walks.length - reach)) +
        (at(access, 0, -1.4) ? 0 : 1) +
        (at(clear, 0, 4) ? 1 : 0);
      if (score > best) {
        best = score;
        angle = t;
      }
    }
    return angle;
  }
  function postAngle(kind: string, x: number, z: number) {
    for (const distance of [1, 2, 3.5, 6, 10])
      for (let i = 0; i < 16; i++) {
        const t = (i * Math.PI) / 8,
          u = x + distance * Math.cos(t),
          v = z - distance * Math.sin(t);
        if (onRoad(u, v) || (kind !== "hydrant" && access(u, v))) return t;
      }
    return 0;
  }
  function fit(kind: string, x: number, z: number) {
    if (!open(x, z) || crowded(kind, x, z)) return;
    if (kind === "bench") return seatAngle(x, z);
    const r = kind === "rack" ? 0.45 : 0.32;
    if (!open(x + r, z) || !open(x - r, z) || !open(x, z + r) || !open(x, z - r)) return;
    return postAngle(kind, x, z);
  }
  function settle(kind: string, x: number, z: number): Site | undefined {
    const angle = fit(kind, x, z);
    if (angle !== undefined) return { kind, x, z, angle, radius: 0, mapped: true };
    // Only road, path and pad edges are approximate. Never pull a point out of
    // a building or the water, or slide it past a neighbor.
    if ((!onRoad(x, z) && !onTrail(x, z) && !clear(x, z)) || crowded(kind, x, z)) return;
    for (let d = 0.15; d < 1.6; d += 0.15)
      for (let i = 0; i < 24; i++) {
        const t = (i * Math.PI) / 12,
          u = x + d * Math.cos(t),
          v = z + d * Math.sin(t),
          turned = fit(kind, u, v);
        if (turned !== undefined)
          return { kind, x: u, z: v, angle: turned, radius: 0, mapped: true, surveyed: [x, z] };
      }
  }
  const replaced = new Set<Site>();
  for (const [record, a, b, kind] of records) {
    if (record !== "fixture") continue;
    const site = settle(kind, +a, +b);
    if (!site) continue;
    let nearest = Infinity;
    for (const { site: s, distance } of around(site.x, site.z)) {
      if (!inferred.has(s)) continue;
      const lamps = isLamp(kind) && isLamp(s.kind);
      const gap = lamps ? lampSpacing : kind === s.kind ? 4 : kind === "bench" ? 2.5 : 1.7;
      if (distance >= gap) continue;
      replaced.add(s);
      // The survey has positions only. Keep the lamp style chosen for this street.
      if (lamps && distance < nearest) {
        nearest = distance;
        site.kind = s.kind;
      }
    }
    sites.push(site);
    indexSite(cells, site);
  }
  if (replaced.size) {
    const kept = sites.filter((s) => !replaced.has(s));
    sites.length = 0;
    for (const site of kept) sites.push(site);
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
          sites.some((s) => s.mapped && isLamp(s.kind) && Math.hypot(s.x - x, s.z - z) < 13)
        )
          continue;
        if (fitsEdge(x, z, angle, onGrass, clear, access))
          sites.push({ kind, x, z, angle, radius: 0 });
      }
    }
}
