import type { MultiPolygon } from "polygon-clipping";
import { contains, type Point } from "./geography.ts";

// Cut back each side independently of the sampling density of the other
// bends. Leave straight runs, short masonry details and gentle turns alone.
export function shoreline(ring: Point[], blocks: MultiPolygon, aprons: MultiPolygon): Point[] {
  const out: Point[] = [];
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    const [x, z] = ring[i],
      a = ring[(i + n - 1) % n],
      b = ring[i + 1];
    const ax = a[0] - x,
      az = a[1] - z,
      bx = b[0] - x,
      bz = b[1] - z;
    const u = Math.hypot(ax, az),
      v = Math.hypot(bx, bz);
    const trim = Math.min(3.2, 0.45 * u, 0.45 * v);
    if (trim < 1.25 || ax * bx + az * bz < -0.6 * u * v) {
      out.push(ring[i]);
      continue;
    }
    // Tangent quadratic. Never consume the entire edge between two turns.
    // At a recessed paved corner the curve creates a small wedge of dry
    // land. Continue the existing stone across it instead of growing turf.
    if (
      az * bx - ax * bz > 0 &&
      contains(blocks, x - 0.2 * (ax / u + bx / v), z - 0.2 * (az / u + bz / v))
    ) {
      aprons.push([
        [
          [x, z],
          [x + (ax * trim) / u, z + (az * trim) / u],
          [x + (bx * trim) / v, z + (bz * trim) / v],
          [x, z],
        ],
      ]);
    }
    const count = Math.ceil(trim * 3);
    for (let j = 0; j <= count; j++) {
      const t = j / count,
        left = (trim * (1 - t) ** 2) / u,
        right = (trim * t * t) / v;
      out.push([x + ax * left + bx * right, z + az * left + bz * right]);
    }
  }
  out.push(out[0]);
  return out;
}
