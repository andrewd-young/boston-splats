import type { MultiPolygon } from "polygon-clipping";
import { noise } from "./relief.ts";
import { xyz } from "./geography.ts";
import { type Batch, finish } from "./geometry.ts";
import { Color } from "three";

const step = 0.2,
  shoulder = 0.065;
type Sample = { x: number; z: number; d: number; h: number; index?: number };
type Edge = { x: number; z: number; dx: number; dz: number; length2: number };

// Scan the union once. Crossings give the sign, nearby segments the distance.
// Only rows within a streamed ground tile need individual mesh samples.
export function pathField(paths: MultiPolygon) {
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
  function sample(i: number, j: number): Sample {
    const x = i * step,
      z = j * step,
      row = rows.get(j);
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
        dist = Math.min(dist, (u - e.dx * t) ** 2 + (v - e.dz * t) ** 2);
      }
    }
    const d = (inside ? 1 : -1) * Math.sqrt(dist);
    if (d < -0.4) return { x, z, d, h: 0 };
    const wear = noise(x * 1.6, z * 1.6);
    const edge = d + 0.09 * (wear - 0.5) + 0.058 * (noise(x * 5, z * 5) - 0.5);
    const h =
      0.019 +
      0.026 * noise(x * 0.35, z * 0.35) +
      0.014 * wear +
      0.009 * noise(x * 3, z * 3) +
      0.024 * Math.min(1, Math.max(0, d));
    return { x, z, d: edge, h };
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
  function draw(batch: Batch, x: number, z: number) {
    const color = new Color(0xffffff);
    function vertex(p: Sample) {
      if (p.index === undefined) {
        p.index = batch.positions.length / 3;
        const y = p.h * Math.min(1, Math.max(0, p.d / shoulder));
        batch.vertex(xyz(p.x, y, p.z), color, p.d, 1, finish.path);
      }
      return p.index;
    }
    // Split at the foot and crest of the rolled edge, sharing the contour
    // between neighboring triangles even where paths meet or turn.
    function triangle(a: Sample, b: Sample, c: Sample) {
      if (Math.max(a.d, b.d, c.d) <= 0) return;
      if (Math.min(a.d, b.d, c.d) >= shoulder) {
        batch.indices.push(vertex(a), vertex(b), vertex(c));
        return;
      }
      let face = [a, b, c];
      for (const d of [0, shoulder]) {
        const upper: Sample[] = [],
          lower: Sample[] = [];
        let p = face[face.length - 1];
        for (const q of face) {
          if (p.d < d !== q.d < d) {
            const t = (d - p.d) / (q.d - p.d);
            const cut = {
              x: p.x + t * (q.x - p.x),
              z: p.z + t * (q.z - p.z),
              h: p.h + t * (q.h - p.h),
              d,
            };
            upper.push(cut);
            lower.push(cut);
          }
          (q.d < d ? lower : upper).push(q);
          p = q;
        }
        if (d > 0) emit(lower);
        face = upper;
      }
      emit(face);
    }
    function emit(face: Sample[]) {
      for (let i = 2; i < face.length; i++)
        batch.indices.push(vertex(face[0]), vertex(face[i - 1]), vertex(face[i]));
    }
    const n = 32 / step;
    let previous: Sample[] = [];
    for (let j = z / step; j <= z / step + n; j++) {
      const row = rows.get(j),
        current: Sample[] = [];
      if (row)
        for (let k = 0; k < row.cuts.length; k += 2) {
          const l = Math.max(0, Math.floor((row.cuts[k] - x) / step) - 2),
            r = Math.min(n, Math.ceil((row.cuts[k + 1] - x) / step) + 2);
          for (let i = l; i <= r; i++) current[i] = sample(x / step + i, j);
        }
      if (j > z / step)
        for (let i = 0; i < n; i++) {
          if (!previous[i] && !current[i]) continue;
          const at = (r: Sample[], k: number, v: number) => r[k] ?? sample(x / step + k, v);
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
  return { draw, elevation };
}
