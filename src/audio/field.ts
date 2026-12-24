// SPDX-License-Identifier: MIT
import {
  deck,
  indexSite,
  surfaceTest,
  tileKey,
  tileSize,
  type Site,
  type Point,
} from "../generation/geography.ts";
import type { District } from "../generation/district.ts";
import type { PavingPlan } from "../terrain/paving.ts";
import { finish } from "../render/geometry.ts";
import type { MultiPolygon } from "polygon-clipping";

export type Floor =
  "brick" | "stone" | "concrete" | "asphalt" | "grass" | "leaves" | "gravel" | "earth" | "wood";
const materials = new Map<number, Floor>([
  [finish.paving, "brick"],
  [finish.pavers, "stone"],
  [finish.path, "asphalt"],
  [finish.road, "asphalt"],
  [finish.gravel, "gravel"],
  [finish.packed, "earth"],
]);

// Reuse the clipped shapes, including the short ramps at intersections.
export function surfaceAt(
  map: Pick<District, "spans" | "onGrass" | "onTurf" | "onRoad" | "onParking" | "stairPads"> & {
    terrain: Pick<District["terrain"], "woodland" | "density" | "shoreline">;
  },
  plan: PavingPlan,
  trail: (x: number, z: number) => boolean,
) {
  const layers = new Map<Floor, MultiPolygon>();
  for (const list of [plan.pavedAreas, plan.ramps])
    for (const [, kind, polygons] of list) {
      const name = materials.get(kind);
      if (!name) continue;
      let shapes = layers.get(name);
      if (!shapes) layers.set(name, (shapes = []));
      for (const polygon of polygons) shapes.push(polygon);
    }
  const tests = Array.from(layers, ([name, shape]) => ({ name, hit: surfaceTest(shape) }));
  const stairs = surfaceTest(map.stairPads);
  const docks = map.spans.filter((s) => s.dock && !s.landing);
  const landings = map.spans.filter((s) => s.landing);
  return (x: number, z: number, y: number): Floor => {
    if (deck(landings, x, z, y) !== undefined) return "stone";
    if (deck(docks, x, z, y) !== undefined) return "wood";
    if (stairs(x, z) || deck(map.spans, x, z, y) !== undefined) return "concrete";
    if (map.onRoad(x, z) || map.onParking(x, z) || trail(x, z)) return "asphalt";
    if (map.onTurf(x, z)) return "grass";
    if (map.onGrass(x, z)) {
      // The same mask drives the scattered leaves. A canopy alone does
      // not imply litter on a swept walk or a mown lawn.
      const { woodland, density, shoreline } = map.terrain;
      if (woodland(x, z)) return "leaves";
      const cover = density(x, z);
      if (cover < 0.35 && shoreline(x, z) > 0.5) return "gravel";
      return cover < 0.2 ? "earth" : "grass";
    }
    for (const test of tests) if (test.hit(x, z)) return test.name;
    return "concrete";
  };
}

// Sample long road segments by length, so splitting a survey line does not
// make it louder. Keep the lookup local even as new districts are added.
type Network = Pick<District, "sites" | "onRoad" | "blocked" | "inWater" | "laneRuns"> & {
  profile: Pick<District["profile"], "landmarks">;
};
function roads(map: Network) {
  const cells = new Map<string, { x: number; z: number; mass: number; reach: number }[]>();
  const key = (x: number, z: number) => Math.floor(x / 240) + "," + Math.floor(z / 240);
  function line([x, z]: Point, [u, v]: Point, lanes: number, reach: number) {
    const length = Math.hypot(u - x, v - z);
    const n = Math.ceil(length / 16);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        a = x + (u - x) * t,
        b = z + (v - z) * t;
      const id = key(a, b);
      let bucket = cells.get(id);
      if (!bucket) cells.set(id, (bucket = []));
      bucket.push({ x: a, z: b, mass: (length / n) * lanes, reach });
    }
  }
  for (const { path, f, b } of map.laneRuns) {
    const lanes = f + b;
    if (lanes < 2) continue;
    for (let i = 1; i < path.length; i++) line(path[i - 1], path[i], lanes, lanes >= 3 ? 108 : 62);
  }
  for (const place of map.profile.landmarks ?? [])
    for (const { a, b, lanes } of place.traffic ?? []) line(a, b, lanes, 240);
  return (x: number, z: number, rightX: number, rightZ: number) => {
    let energy = 0,
      pan = 0;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const bucket = cells.get(key(x + i * 240, z + j * 240));
        if (!bucket) continue;
        for (const s of bucket) {
          const dx = s.x - x,
            dz = s.z - z,
            d2 = dx * dx + dz * dz;
          if (d2 >= s.reach * s.reach) continue;
          const d = Math.sqrt(d2);
          let w = (s.mass * (1 - d / s.reach) ** 2) / (55 + d);
          // Sample intervening footprints, leaving some sound around corners.
          for (let k = 6; k < d - 2; k += 14)
            if (map.blocked(x + (dx * k) / d, z + (dz * k) / d)) {
              w *= 0.24;
              break;
            }
          energy += w;
          pan += (w * (dx * rightX + dz * rightZ)) / Math.max(8, d);
        }
      }
    return { wash: 1 - Math.exp(-energy * 0.38), bearing: pan / Math.max(0.1, energy) };
  };
}

export function surroundings(map: Network) {
  const distant = roads(map);
  const trees = new Map<string, Site[]>();
  for (const s of map.sites) if (s.kind === "tree") indexSite(trees, s);
  const rays = Array.from({ length: 16 }, (_, i) => ({
    x: Math.cos((i * Math.PI) / 8),
    z: Math.sin((i * Math.PI) / 8),
  }));
  return (x: number, z: number, yaw: number) => {
    const rightX = Math.cos(yaw),
      rightZ = -Math.sin(yaw);
    let canopy = 0,
      side = 0,
      perch: Site | undefined,
      score = 0,
      other: Site | undefined,
      second = 0;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const bucket = trees.get(tileKey(x + i * tileSize, z + j * tileSize));
        if (!bucket) continue;
        for (const s of bucket) {
          const dx = s.x - x,
            dz = s.z - z,
            d = Math.hypot(dx, dz);
          const w = Math.max(0, 1 - d / 26) ** 2 * Math.min(1, s.radius / 3);
          canopy += w;
          side += (w * (dx * rightX + dz * rightZ)) / Math.max(4, d);
          if (w > score) {
            other = perch;
            second = score;
            score = w;
            perch = s;
          } else if (w > second) {
            other = s;
            second = w;
          }
        }
      }
    let water = 0,
      bank = 0,
      street = 0,
      pan = 0;
    for (const ray of rays) {
      const sideOfRay = ray.x * rightX + ray.z * rightZ;
      let wet = false;
      for (let d = 1; d <= 32; d += 2) {
        const u = x + d * ray.x,
          v = z + d * ray.z;
        if (map.blocked(u, v)) break;
        if (!wet && d < 19 && map.inWater(u, v)) {
          const w = (1 - d / 19) ** 2;
          water += w;
          bank += sideOfRay * w;
          wet = true;
        }
        if (!map.onRoad(u, v)) continue;
        const weight = (1 - d / 35) ** 2;
        street += weight;
        pan += weight * sideOfRay;
        break;
      }
    }
    return {
      leaves: Math.min(1, canopy / 2),
      side: side / Math.max(0.5, canopy),
      perch,
      other,
      ...distant(x, z, rightX, rightZ),
      water: Math.min(1, water / 6),
      bank: bank / Math.max(0.5, water),
      traffic: Math.min(1, street / 6),
      road: pan / Math.max(1, street),
    };
  };
}
