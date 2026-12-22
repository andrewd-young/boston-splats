import type { MultiPolygon, Polygon } from "polygon-clipping";
import type { Site, Span } from "../generation/geography.ts";

function hash(i: number, j: number) {
  let a = Math.imul(i, 73856093) ^ Math.imul(j, 19349663);
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d);
  return ((a ^ (a >>> 15)) >>> 0) / 4294967296;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    a = smooth(x - i),
    b = smooth(z - j);
  return (
    (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) +
    (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
  );
}
// Half-metre samples. Scan polygon rings together so paths and islands stay clear.
export function relief(
  grass: MultiPolygon,
  sites: Site[],
  spans: Span[],
  paths: MultiPolygon = [],
  water: MultiPolygon = [],
  defaultCare = 0.5,
  lawns: { shape: MultiPolygon; care: number }[] = [],
) {
  const cell = 0.5;
  const rings = grass.flat(),
    points = rings.flat();
  // A paved district can have paths without any lawn. Keep the sample grid finite.
  if (!points.length) points.push(...paths.flat(2));
  if (!points.length) points.push([0, 0]);
  const left = Math.floor(Math.min(...points.map((p) => p[0]))) - 3,
    lo = Math.floor(Math.min(...points.map((p) => p[1]))) - 3;
  const width = (Math.ceil(Math.max(...points.map((p) => p[0]))) - left + 4) * 2;
  const height = (Math.ceil(Math.max(...points.map((p) => p[1]))) - lo + 4) * 2;
  const distance = new Uint8Array(width * height),
    cover = new Uint8Array(width * height),
    rise = new Uint8Array(width * height),
    zones = new Uint8Array(2 * width * height);
  function scan(polygon: Polygon, paint: (start: number, end: number) => void) {
    const rows = new Map<number, number[]>();
    for (const ring of polygon)
      for (let k = 0, prev = ring.length - 1; k < ring.length; prev = k++) {
        const [x, z] = ring[prev],
          [u, v] = ring[k];
        for (
          let j = Math.max(0, Math.ceil((Math.min(z, v) - lo) / cell));
          j < Math.min(height, (Math.max(z, v) - lo) / cell);
          j++
        ) {
          if (!rows.has(j)) rows.set(j, []);
          rows
            .get(j)!
            .push(Math.ceil((x + ((u - x) * (lo + j * cell - z)) / (v - z) - left) / cell));
        }
      }
    for (const [j, hits] of rows) {
      hits.sort((a, b) => a - b);
      for (let m = 0; m < hits.length; m += 2)
        paint(j * width + Math.max(0, hits[m]), j * width + Math.min(width, hits[m + 1]));
    }
  }
  // Reuse the same scanlines for profile areas, including their holes.
  // Reserve zero for paving. Store 0–100% care until the density pass.
  const code = (care: number) => 1 + Math.round(100 * Math.min(1, Math.max(0, care)));
  for (const polygon of grass)
    scan(polygon, (start, end) => {
      distance.fill(32, start, end);
      cover.fill(code(defaultCare), start, end);
    });
  for (const { shape, care } of lawns) {
    const value = code(care);
    for (const polygon of shape)
      scan(polygon, (start, end) => {
        for (let i = start; i < end; i++) if (cover[i]) cover[i] = value;
      });
  }
  // Soften the relief to zero near fixed surfaces and furniture.
  function clear(x: number, z: number, r: number) {
    const a = Math.round((x - left) / cell),
      b = Math.round((z - lo) / cell);
    for (let j = Math.max(0, b - r); j <= Math.min(height - 1, b + r); j++)
      for (let i = Math.max(0, a - r); i <= Math.min(width - 1, a + r); i++)
        distance[j * width + i] = 0;
  }
  for (const site of sites) if (!site.lawn && site.kind !== "reeds") clear(site.x, site.z, 1);
  for (const { a, b, width } of spans) {
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]));
    for (let i = 0; i <= n; i++)
      clear(
        a[0] + ((b[0] - a[0]) * i) / n,
        a[1] + ((b[1] - a[1]) * i) / n,
        Math.ceil(width / cell),
      );
  }
  for (const step of [1, -1]) {
    for (
      let i = step > 0 ? width : distance.length - width - 1;
      i >= width && i < distance.length - width;
      i += step
    ) {
      if (distance[i])
        distance[i] = Math.min(
          distance[i],
          1 +
            Math.min(
              distance[i - step],
              distance[i - step * width],
              distance[i - step * (width + 1)],
              distance[i - step * (width - 1)],
            ),
        );
    }
  }
  for (let k = 0; k < distance.length; k++) {
    const d = distance[k];
    if (!cover[k]) continue;
    const x = left + (k % width) * cell,
      z = lo + Math.floor(k / width) * cell;
    const broad = noise(x * 0.087, z * 0.087),
      clump = noise(x * 0.38, z * 0.38),
      fine = noise(x * 1.25, z * 1.25);
    const lift = 0.026 + 0.34 * broad * broad + 0.064 * clump;
    // Shorter wavelengths continue into the shoulders, keeping the boundary fixed.
    const hummock = (0.012 + 0.043 * fine * fine) * smooth(Math.max(0, Math.min(1, (d - 1) / 2)));
    rise[k] = Math.round(500 * (hummock + lift * smooth(Math.min(1, Math.max(0, (d - 2) / 8)))));
    const care = (cover[k] - 1) / 100;
    zones[2 * k + 1] = care * 127;
    const wild = Math.min(1, 0.19 + 0.78 * clump + 0.31 * fine);
    const mown = 0.69 + 0.16 * clump + 0.12 * fine;
    const edge = d < 2 ? 0.77 + 0.16 * care + 0.07 * fine : 1;
    cover[k] = 255 * edge * (wild + (mown - wild) * care);
  }
  for (const { x, z, lawn, radius } of sites)
    if (lawn) {
      const a = (x - left) / cell,
        b = (z - lo) / cell,
        r = (0.54 + radius * 0.2) / cell;
      for (let j = Math.floor(b - r * 1.6); j <= b + r * 1.6; j++)
        for (let i = Math.floor(a - r * 1.6); i <= a + r * 1.6; i++) {
          const t = Math.hypot(i - a, j - b) / r + 0.24 * (hash(i, j) - 0.5);
          cover[j * width + i] *= smooth(Math.min(1, Math.max(0, t - 0.42)));
        }
    }
  // Reuse the clearance grid for a narrow, metre-scale band of bank material.
  // Measure against whole segments so long straight shorelines have no gaps.
  distance.fill(0);
  const radius = 3 / cell;
  for (const ring of water.flat()) {
    for (let n = 1; n < ring.length; n++) {
      const x = (ring[n - 1][0] - left) / cell,
        z = (ring[n - 1][1] - lo) / cell;
      const dx = (ring[n][0] - ring[n - 1][0]) / cell,
        dz = (ring[n][1] - ring[n - 1][1]) / cell;
      const length2 = dx * dx + dz * dz;
      if (!length2) continue;
      const start = Math.max(0, Math.ceil(x + Math.min(0, dx) - radius));
      const end = Math.min(width - 1, x + Math.max(0, dx) + radius);
      for (
        let j = Math.max(0, Math.ceil(z + Math.min(0, dz) - radius));
        j <= Math.min(height - 1, z + Math.max(0, dz) + radius);
        j++
      )
        for (let i = start; i <= end; i++) {
          const t = Math.min(1, Math.max(0, ((i - x) * dx + (j - z) * dz) / length2));
          const f = 1 - ((i - x - t * dx) ** 2 + (j - z - t * dz) ** 2) / (radius * radius);
          if (f <= 0) continue;
          const k = j * width + i;
          distance[k] = Math.max(distance[k], 255 * f * f);
        }
    }
  }
  // Red carries root wear and grass cover. The second channel runs
  // from wet shoreline through natural grass to closely cut lawn.
  for (let k = 0; k < cover.length; k++) {
    cover[k] *= 1 - (0.78 * distance[k]) / 255;
    zones[2 * k] = cover[k];
    zones[2 * k + 1] = distance[k] ? 128 - distance[k] * 0.5 : 128 + zones[2 * k + 1];
  }
  function sample(field: Uint8Array, x: number, z: number) {
    const u = (x - left) / cell,
      v = (z - lo) / cell,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 0 || i >= width - 1 || j < 0 || j >= height - 1) return 0;
    const a = u - i,
      b = v - j,
      k = i + width * j;
    return a + b < 1
      ? field[k] * (1 - a - b) + a * field[k + 1] + b * field[k + width]
      : (a + b - 1) * field[k + width + 1] + (1 - a) * field[k + width] + (1 - b) * field[k + 1];
  }
  return {
    left,
    lo,
    width,
    height,
    zones,
    cell,
    elevation: (x: number, z: number) => sample(rise, x, z) / 500,
    shoreline: (x: number, z: number) => sample(distance, x, z) / 255,
    density: (x: number, z: number) => sample(cover, x, z) / 255,
  };
}
