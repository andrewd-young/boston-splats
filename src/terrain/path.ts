import type { MultiPolygon } from "polygon-clipping";
import { noise } from "./relief.ts";
const step = 0.2,
  shoulder = 0.065;
export type PathSample = { x: number; z: number; d: number; h: number; soft: boolean };
type Edge = { x: number; z: number; dx: number; dz: number; length2: number };

// Scan the union once. Crossings give the sign, nearby segments the distance.
// Only rows within a streamed ground tile need individual mesh samples.
export function pathField(paths: MultiPolygon, onGrass: (x: number, z: number) => boolean) {
  const rows = new Map<number, { cuts: number[]; edges: Edge[] }>();
  for (const ring of paths.flat())
    for (let k = 1; k < ring.length; k++) {
      const [x, z] = ring[k - 1],
        [u, v] = ring[k];
      const dx = u - x,
        dz = v - z,
        length2 = dx * dx + dz * dz;
      if (!length2) continue;
      const edge = { x, z, dx, dz, length2 };
      const a = Math.min(z, v),
        b = Math.max(z, v);
      for (let j = Math.floor((a - 1) / step); j <= Math.ceil((b + 1) / step); j++) {
        if (!rows.has(j)) rows.set(j, { cuts: [], edges: [] });
        const row = rows.get(j)!;
        row.edges.push(edge);
        if (j * step >= a && j * step < b) row.cuts.push(x + (dx * (j * step - z)) / dz);
      }
    }
  for (const row of rows.values()) row.cuts.sort((a, b) => a - b);
  function sample(i: number, j: number): PathSample {
    const x = i * step,
      z = j * step,
      row = rows.get(j);
    let nearest: Edge | undefined,
      along = 0;
    let inside = false,
      dist = 1;
    if (row) {
      for (const cut of row.cuts) {
        if (cut > x) break;
        inside = !inside;
      }
      for (const e of row.edges) {
        const u = x - e.x,
          v = z - e.z;
        if (u < Math.min(0, e.dx) - 1 || u > Math.max(0, e.dx) + 1) continue;
        const t = Math.min(1, Math.max(0, (u * e.dx + v * e.dz) / e.length2));
        const squared = (u - e.dx * t) ** 2 + (v - e.dz * t) ** 2;
        if (squared < dist) {
          dist = squared;
          nearest = e;
          along = t;
        }
      }
    }
    const d = (inside ? 1 : -1) * Math.sqrt(dist);
    if (d < -0.4) return { x, z, d, h: 0, soft: false };
    // Clipped rings have the path on the left. Probe the actual surface
    // on the right, including where a long edge changes neighbors.
    let soft = false;
    if (nearest && d < 0.55) {
      const e = nearest,
        offset = 0.14 / Math.sqrt(e.length2);
      soft = onGrass(e.x + e.dx * along + e.dz * offset, e.z + e.dz * along - e.dx * offset);
    }
    const wear = noise(x * 1.6, z * 1.6);
    const edge = soft ? d + 0.09 * (wear - 0.5) + 0.058 * (noise(x * 5, z * 5) - 0.5) : d;
    const h =
      0.019 +
      0.026 * noise(x * 0.35, z * 0.35) +
      0.014 * wear +
      0.009 * noise(x * 3, z * 3) +
      0.024 * Math.min(1, Math.max(0, d));
    return { x, z, d: edge, h, soft };
  }
  function elevation(x: number, z: number) {
    const i = Math.floor(x / step),
      j = Math.floor(z / step);
    if (!rows.has(j) && !rows.has(j + 1)) return 0;
    const u = x / step - i,
      v = z / step - j;
    const a = sample(i + 1, j),
      b = sample(i, j + 1),
      c = u + v < 1 ? sample(i, j) : sample(i + 1, j + 1);
    const mix = (key: "d" | "h") =>
      a[key] * (u + v < 1 ? u : 1 - v) +
      b[key] * (u + v < 1 ? v : 1 - u) +
      c[key] * Math.abs(1 - u - v);
    return mix("h") * Math.min(1, Math.max(0, mix("d") / shoulder));
  }
  function triangles(
    x: number,
    z: number,
    triangle: (a: PathSample, b: PathSample, c: PathSample) => void,
  ) {
    const n = 32 / step;
    let previous: PathSample[] = [];
    for (let j = z / step; j <= z / step + n; j++) {
      const row = rows.get(j),
        current: PathSample[] = [];
      if (row)
        for (let k = 0; k < row.cuts.length; k += 2) {
          const l = Math.max(0, Math.floor((row.cuts[k] - x) / step) - 2),
            r = Math.min(n, Math.ceil((row.cuts[k + 1] - x) / step) + 2);
          for (let i = l; i <= r; i++) current[i] = sample(x / step + i, j);
        }
      if (j > z / step)
        for (let i = 0; i < n; i++) {
          if (!previous[i] && !current[i]) continue;
          const at = (r: PathSample[], k: number, v: number) => r[k] ?? sample(x / step + k, v);
          const a = at(previous, i, j - 1),
            b = at(previous, i + 1, j - 1),
            c = at(current, i, j),
            d = at(current, i + 1, j);
          triangle(a, b, c);
          triangle(b, d, c);
        }
      previous = current;
    }
  }
  return { triangles, elevation, shoulder };
}
