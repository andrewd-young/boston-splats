import type { Site } from "./geography.ts";
import { trunkRadius } from "./trees.ts";
import { carDimensions } from "../streets/parking.ts";

export const bodyRadius = 0.24;
type Position = { x: number; z: number };
const posts = new Map(
  Object.entries({
    pole: 0.15,
    lamp: 0.14,
    globe: 0.17,
    post: 0.05,
    meter: 0.11,
    hydrant: 0.21,
    bin: 0.32,
    signal: 0.13,
    pedestrianSignal: 0.09,
    junction: 0.09,
    lotPier: 0.3,
  }),
);

// Boxes use the assembly's local X axis. Round props have zero box extents
// and a skin radius, so the same nearest-point test handles both.
function collider(site: Site) {
  const { kind, x, z, level = 0 } = site;
  let angle = site.angle ?? 0,
    width = 0,
    depth = 0,
    radius = 0;
  if (site.footprint) [width, depth] = site.footprint;
  else if (kind === "planter") {
    angle = 0;
    width = depth = 0.69;
  } else if (kind === "car") {
    const body = carDimensions(x, z);
    width = body.width / 2;
    depth = body.length / 2;
  } else if (kind === "tree") radius = trunkRadius(site);
  else if (kind === "bench" || kind === "rack" || kind === "carts") {
    angle = Math.PI / 2 - angle;
    width = kind === "bench" ? 1 : kind === "rack" ? 0.4 : 0.67;
    depth = kind === "rack" ? 0.04 : 0.35;
  } else {
    radius = posts.get(kind) ?? 0;
    if (!radius) return;
  }
  return { x, z, level, width, depth, radius, c: Math.cos(angle), s: Math.sin(angle) };
}
type Collider = NonNullable<ReturnType<typeof collider>>;
const cell = (n: number) => Math.floor(n / 5);
const key = (i: number, j: number) => i * 65536 + j;
export function contacts(sites: Site[]) {
  const grid = new Map<number, Collider[]>();
  for (const site of sites) {
    const b = collider(site);
    if (!b) continue;
    const reach = Math.hypot(b.width, b.depth) + b.radius + bodyRadius;
    for (let i = cell(b.x - reach); i <= cell(b.x + reach); i++)
      for (let j = cell(b.z - reach); j <= cell(b.z + reach); j++) {
        const k = key(i, j);
        const list = grid.get(k);
        if (list) list.push(b);
        else grid.set(k, [b]);
      }
  }
  // Optional correction projects the proposed step onto the tangent. The
  // walker rechecks the result against adjacent objects and solid ground.
  return (x: number, z: number, level: number, pad: number, correct?: Position) => {
    const list = grid.get(key(cell(x), cell(z)));
    if (!list) return false;
    for (const b of list) {
      if (level > b.level + 1.7 || level + 1.8 < b.level) continue;
      const dx = x - b.x,
        dz = z - b.z;
      const u = dx * b.c + dz * b.s,
        v = dx * b.s - dz * b.c;
      const a = u - Math.max(-b.width, Math.min(b.width, u));
      const d = v - Math.max(-b.depth, Math.min(b.depth, v));
      const r = pad + b.radius,
        dist = a * a + d * d;
      if (dist >= r * r) continue;
      if (correct && dist > 0) {
        const push = (r + 0.0001) / Math.sqrt(dist) - 1;
        correct.x = x + (a * b.c + d * b.s) * push;
        correct.z = z + (a * b.s - d * b.c) * push;
      }
      return true;
    }
    return false;
  };
}
