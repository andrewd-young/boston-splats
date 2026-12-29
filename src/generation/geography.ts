import { grade } from "../terrain/grade.ts";
import type { BuildingIdentity } from "./identity.ts";
import type { Habit, Species } from "./trees.ts";
import type { FrontageStyle, StoreDesign, Venue } from "./neighborhood.ts";
import type { Run } from "./crossings.ts";
import type { Court } from "./forecourt.ts";
import type { Pair, MultiPolygon } from "polygon-clipping";
import type { Elevation, Shop } from "./architecture.ts";
export type Point = Pair;
export type Wall = {
  datum?: number;
  identity?: BuildingIdentity;
  style?: FrontageStyle;
  id: string;
  kind: string;
  top: number;
  base: number;
  street: boolean;
  a: Point;
  b: Point;
  courts?: Court[];
  shop?: Shop;
  elevation?: Elevation;
  panel?: number;
  store?: StoreDesign;
  venues?: { l: number; r: number; door: number; venue: Venue }[];
  oriel?: boolean;
  entry?: boolean;
  entryAt?: number;
  tight?: boolean;
  rear?: boolean;
  loadingBay?: number;
};
export type Site = {
  kind: string;
  parkingYaw?: number;
  footprint?: Point;
  variant?: number;
  x: number;
  z: number;
  radius: number;
  level?: number;
  borderDepth?: number;
  lawn?: boolean;
  garden?: boolean;
  habit?: Habit;
  species?: Species;
  trunkRadius?: number;
  // Crown radius and total height measured from LiDAR, in metres. A crowded tree
  // lacks the low limbs of an open yard tree, whether woodland neighbors shade
  // them out or crews prune them over a street or walk.
  crown?: { radius: number; height: number; crowded: boolean };
  mapped?: boolean;
  // Part of a planned row or landmark layout that holds its position.
  designed?: boolean;
  // Source position, when a mapped site had to move to clear ground.
  surveyed?: Point;
  treeRun?: number;
  stripWidth?: number;
  crownSpace?: number[];
  angle?: number;
  twin?: boolean;
  banner?: number;
  labels?: [number, number];
};
export type Lot = {
  datum?: number;
  id: string;
  top: number;
  ring: Point[];
  // Present where the roof is drawn in detail. The pitch is undefined on a flat one.
  // A gable continues the material of the wall below it.
  roof?: { pitch?: "G" | "H" | "L"; wall?: Wall };
};
export type Span = Run & {
  treads?: number;
  screenTop?: boolean;
  customPiers?: boolean;
  dividerStart?: number;
  dividerEnd?: number;
  opening?: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  na: Point;
  nb: Point;
  distance: number;
  length: number;
  last: boolean;
};
export { grade };
// Map +z is forward at yaw zero. Reflect z once into Three's right-handed Y-up space.
export const xyz = (x: number, y: number, z: number): [number, number, number] => [
  x,
  y + grade(x, z),
  -z,
];
export const tileSize = 32;
export const tileKey = (x: number, z: number) =>
  Math.floor(x / tileSize) + "," + Math.floor(z / tileSize);
export function indexSite(cells: Map<string, Site[]>, site: Site, x = site.x, z = site.z) {
  const key = tileKey(x, z);
  const bucket = cells.get(key);
  if (bucket) bucket.push(site);
  else cells.set(key, [site]);
}
export function seed(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function random(id: string) {
  let n = seed(id);
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
function crossesRay(x: number, z: number, a: Point, b: Point) {
  return a[1] > z !== b[1] > z && x < a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
}
// Meters from a point to the nearest edge of an outline, or zero within it.
export function distanceTo(x: number, z: number, ring: Point[]) {
  if (inside(x, z, ring)) return 0;
  let least = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i],
      [c, d] = ring[(i + 1) % ring.length];
    const u = c - a,
      v = d - b,
      along = ((x - a) * u + (z - b) * v) / (u * u + v * v || 1),
      share = Math.max(0, Math.min(1, along));
    least = Math.min(least, Math.hypot(x - a - u * share, z - b - v * share));
  }
  return least;
}
export function inside(x: number, z: number, ring: Point[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if (crossesRay(x, z, ring[i], ring[j])) hit = !hit;
  }
  return hit;
}
export function contains(polygons: MultiPolygon, x: number, z: number) {
  return polygons.some(
    ([outer, ...holes]) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h)),
  );
}
export function deck(spans: Span[], x: number, z: number, previous?: number) {
  for (const s of spans) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    const { a, b, width: w, start, end, na, nb } = s;
    const u = x - a[0],
      v = z - a[1],
      dx = b[0] - a[0],
      dz = b[1] - a[1];

    // Interpolate the exact triangles used by the two halves of the slab.
    // Each runs from the first centre to the opposite outer corner.
    const side = (u * dz - v * dx >= 0 ? 1 : -1) * w;
    const bx = dx + side * nb[0],
      bz = dz + side * nb[1];
    const ax = side * na[0],
      az = side * na[1];
    let t: number;
    if (side * (u * bz - v * bx) >= 0) {
      if (side * ((u - ax) * (bz - az) - (v - az) * (bx - ax)) > 1e-7) continue;
      t = (u * az - v * ax) / (bx * az - bz * ax);
    } else t = (u * nb[1] - v * nb[0]) / (dx * nb[1] - dz * nb[0]);
    if (t < -1e-7 || t > 1.0000001) continue;
    if (s.treads) t = Math.round(t * s.treads) / s.treads;
    // Floating docks use world elevations, independent of the submerged DEM.
    const y = start + t * (end - start) - (s.dock ? grade(x, z) : 0);
    if (previous === undefined || Math.abs(y - previous) < 0.55) return y;
  }
}

// Index immutable, clipped polygons by horizontal bands. A ray only tests
// edges crossing its band. Keep polygons separate so overlaps still form a union.
export function surfaceTest(polygons: MultiPolygon) {
  type Edge = [Point, Point];
  const bands = new Map<number, { lo: number; hi: number; edges: Edge[] }[]>();
  const band = (z: number) => Math.floor(z / 2);
  for (const polygon of polygons) {
    const rows = new Map<number, Edge[]>();
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i],
          b = ring[j];
        if (a[1] === b[1]) continue;
        const edge: Edge = [a, b];
        for (let k = band(Math.min(a[1], b[1])); k <= band(Math.max(a[1], b[1])); k++) {
          if (!rows.has(k)) rows.set(k, []);
          rows.get(k)!.push(edge);
        }
      }
    }
    for (const [k, edges] of rows) {
      if (!bands.has(k)) bands.set(k, []);
      let lo = Infinity,
        hi = -Infinity;
      for (const [a, b] of edges) {
        lo = Math.min(lo, a[0], b[0]);
        hi = Math.max(hi, a[0], b[0]);
      }
      bands.get(k)!.push({ lo, hi, edges });
    }
  }
  return (x: number, z: number) => {
    const row = bands.get(band(z));
    if (!row) return false;
    for (const { lo, hi, edges } of row) {
      if (x < lo || x > hi) continue;
      let hit = false;
      for (const edge of edges) if (crossesRay(x, z, edge[0], edge[1])) hit = !hit;
      if (hit) return true;
    }
    return false;
  };
}
