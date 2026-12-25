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
  soil: MultiPolygon = [],
  litter: MultiPolygon = [],
) {
  const cell = 0.5;
  // Avoid spreading the full city vertex inventory onto the call stack.
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const [outer] of grass.length ? grass : paths)
    for (const [x, z] of outer) {
      x0 = Math.min(x0, x);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
    }
  if (!Number.isFinite(x0)) x0 = x1 = z0 = z1 = 0;
  const left = Math.floor(x0) - 3,
    lo = Math.floor(z0) - 3;
  const width = (Math.ceil(x1) - left + 4) * 2,
    height = (Math.ceil(z1) - lo + 4) * 2;
  // Page only occupied 32 m squares. Page zero is the dry, paved fallback.
  const size = 64,
    columns = Math.ceil(width / size),
    rows = Math.ceil(height / size);
  const pages = new Float32Array(columns * rows);
  let count = 0;
  function reserve(l: number, r: number, j: number) {
    if (j < 0 || j >= height) return;
    for (let x = Math.max(0, l) >> 6; x <= Math.min(width - 1, r) >> 6; x++)
      pages[(j >> 6) * columns + x] = 1;
  }
  function scan(polygon: Polygon, paint: (start: number, end: number, j: number) => void) {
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
        paint(Math.max(0, hits[m]), Math.min(width, hits[m + 1]), j);
    }
  }
  for (const polygon of grass)
    scan(polygon, (l, r, j) => {
      reserve(l - 1, r, j - 1);
      reserve(l - 1, r, j);
      reserve(l - 1, r, j + 1);
    });
  const radius = 3 / cell;
  function banks(paint: (i: number, j: number, f: number) => void) {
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
            paint(i, j, f);
          }
      }
    }
  }
  banks((i, j) => reserve(i, i, j));
  for (let i = 0; i < pages.length; i++) if (pages[i]) pages[i] = ++count;
  const length = (count + 1) * size * size;
  const distance = new Uint8Array(length),
    cover = new Uint8Array(length),
    rise = new Uint8Array(length);
  const stride = size + 1,
    across = Math.ceil(Math.sqrt(count + 1));
  const side = stride * across,
    zones = new Uint8Array(side * side * 2);
  function index(i: number, j: number) {
    const page = pages[(j >> 6) * columns + (i >> 6)];
    return page ? page * 4096 + (j & 63) * 64 + (i & 63) : 0;
  }
  function zone(page: number, i: number, j: number) {
    return 2 * ((Math.floor(page / across) * stride + j) * side + (page % across) * stride + i);
  }
  function fill(poly: Polygon, value: number, initial = false) {
    scan(poly, (l, r, j) => {
      while (l < r) {
        const end = Math.min(r, (l | 63) + 1);
        const k = index(l, j);
        if (initial) {
          distance.fill(32, k, k + end - l);
          cover.fill(value, k, k + end - l);
        } else if (k) for (let i = k; i < k + end - l; i++) if (cover[i]) cover[i] = value;
        l = end;
      }
    });
  }
  // Reserve zero for paving. Store 0–100% care until the density pass.
  const code = (care: number) => 1 + Math.round(100 * Math.min(1, Math.max(0, care)));
  for (const polygon of grass) fill(polygon, code(defaultCare), true);
  for (const { shape, care } of lawns) for (const polygon of shape) fill(polygon, code(care));
  // Only paint existing planting cells. Keep paths, steps and paving clear.
  const worn = 102,
    wooded = 103;
  for (const polygon of soil) fill(polygon, worn);
  for (const polygon of litter) fill(polygon, wooded);
  // Soften the relief to zero near fixed surfaces and furniture.
  function clear(x: number, z: number, r: number, bare = false) {
    const a = Math.round((x - left) / cell),
      b = Math.round((z - lo) / cell);
    for (let j = Math.max(0, b - r); j <= Math.min(height - 1, b + r); j++)
      for (let i = Math.max(0, a - r); i <= Math.min(width - 1, a + r); i++) {
        const k = index(i, j);
        distance[k] = 0;
        if (bare) cover[k] = 0;
      }
  }
  for (const site of sites) if (!site.lawn && site.kind !== "reeds") clear(site.x, site.z, 1);
  for (const { a, b, width, dock } of spans) {
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]));
    for (let i = 0; i <= n; i++)
      clear(
        a[0] + ((b[0] - a[0]) * i) / n,
        a[1] + ((b[1] - a[1]) * i) / n,
        Math.ceil(width / cell),
        dock,
      );
  }
  // Sweep whole pages in geographic order. Read neighbors across page
  // boundaries so a lawn has no visible seams along the packing grid.
  for (const step of [1, -1]) {
    for (let t = 0; t < pages.length; t++) {
      const q = step === 1 ? t : pages.length - 1 - t,
        page = pages[q];
      if (!page) continue;
      const u = (q % columns) * size,
        v = Math.floor(q / columns) * size;
      for (let n = 0; n < 4096; n++) {
        const offset = step === 1 ? n : 4095 - n,
          k = page * 4096 + offset;
        if (!distance[k]) continue;
        const i = u + (offset & 63),
          j = v + (offset >> 6);
        distance[k] = Math.min(
          distance[k],
          1 +
            Math.min(
              distance[index(i - step, j)],
              distance[index(i, j - step)],
              distance[index(i - step, j - step)],
              distance[index(i + step, j - step)],
            ),
        );
      }
    }
  }
  for (let q = 0; q < pages.length; q++) {
    const page = pages[q];
    if (!page) continue;
    for (let offset = 0; offset < 4096; offset++) {
      const k = page * 4096 + offset,
        d = distance[k];
      if (!cover[k]) continue;
      const i = offset & 63,
        j = offset >> 6;
      const x = left + ((q % columns) * size + i) * cell,
        z = lo + (Math.floor(q / columns) * size + j) * cell;
      const broad = noise(x * 0.087, z * 0.087),
        clump = noise(x * 0.38, z * 0.38),
        fine = noise(x * 1.25, z * 1.25);
      const lift = 0.026 + 0.34 * broad * broad + 0.064 * clump;
      // Shorter wavelengths continue into the shoulders, keeping the boundary fixed.
      const hummock = (0.012 + 0.043 * fine * fine) * smooth(Math.max(0, Math.min(1, (d - 1) / 2)));
      rise[k] = Math.round(500 * (hummock + lift * smooth(Math.min(1, Math.max(0, (d - 2) / 8)))));
      const shade = cover[k] === wooded;
      const bare = cover[k] === worn;
      const care = shade || bare ? 0 : (cover[k] - 1) / 100;
      if (shade) zones[zone(page, i, j)] = 255;
      zones[zone(page, i, j) + 1] = care * 127;
      const wild = Math.min(1, 0.19 + 0.78 * clump + 0.31 * fine);
      const mown = 0.69 + 0.16 * clump + 0.12 * fine;
      const edge = d < 2 ? 0.77 + 0.16 * care + 0.07 * fine : 1;
      const density = shade
        ? 0.015 + 0.27 * clump * clump
        : bare
          ? 0.025 + 0.48 * fine * clump
          : wild + (mown - wild) * care;
      cover[k] = 255 * edge * density;
    }
  }
  for (const { x, z, lawn, radius } of sites)
    if (lawn) {
      const a = (x - left) / cell,
        b = (z - lo) / cell,
        r = (0.54 + radius * 0.2) / cell;
      for (let j = Math.floor(b - r * 1.6); j <= b + r * 1.6; j++)
        for (let i = Math.floor(a - r * 1.6); i <= a + r * 1.6; i++) {
          const t = Math.hypot(i - a, j - b) / r + 0.24 * (hash(i, j) - 0.5);
          if (i >= 0 && j >= 0 && i < width && j < height)
            cover[index(i, j)] *= smooth(Math.min(1, Math.max(0, t - 0.42)));
        }
    }
  // Reuse the clearance grid for a narrow, metre-scale band of bank material.
  // Measure against whole segments so long straight shorelines have no gaps.
  distance.fill(0);
  banks((i, j, f) => {
    const k = index(i, j);
    distance[k] = Math.max(distance[k], 255 * f * f);
  });
  // Canopy over the bank leaves a low, mossy floor. Reuse the litter
  // channel only on planted cells, preserving all survey and walk heights.
  for (const tree of sites) {
    if (!tree.lawn || tree.kind !== "tree" || sample(distance, tree.x, tree.z) === 0) continue;
    const a = (tree.x - left) / cell,
      b = (tree.z - lo) / cell,
      r = Math.min(5, tree.radius * 1.24) / cell;
    for (let j = Math.max(0, Math.floor(b - r)); j <= Math.min(height - 1, b + r); j++)
      for (let i = Math.max(0, Math.floor(a - r)); i <= Math.min(width - 1, a + r); i++) {
        const k = index(i, j);
        if (!distance[k] || !cover[k] || Math.hypot(i - a, j - b) > r * (0.83 + 0.17 * hash(i, j)))
          continue;
        zones[zone(k >> 12, i & 63, j & 63)] = 255;
        cover[k] = Math.min(cover[k], 82);
      }
  }
  // Duplicate the right and upper samples for linear filtering on the GPU.
  for (let k = 0; k < length; k++) cover[k] *= 1 - (0.78 * distance[k]) / 255;
  for (let q = 0; q < pages.length; q++) {
    const page = pages[q];
    if (!page) continue;
    for (let j = 0; j <= size; j++)
      for (let i = 0; i <= size; i++) {
        const u = (q % columns) * size + i,
          v = Math.floor(q / columns) * size + j;
        const k = u < width && v < height ? index(u, v) : 0;
        const dest = zone(page, i, j);
        const src = k ? zone(k >> 12, u & 63, v & 63) : 0;
        // Red 0..170 holds inverse lawn cover, 255 flags leaf litter. Linear filtering
        // softens the transition without allocating another citywide channel.
        zones[dest] = zones[src] === 255 ? 255 : 170 - Math.round((cover[k] * 2) / 3);
        zones[dest + 1] = distance[k] ? 128 - distance[k] * 0.5 : 128 + (zones[src + 1] & 127);
      }
  }
  function habitat(x: number, z: number, channel = 1) {
    const i = Math.floor((x - left) / cell),
      j = Math.floor((z - lo) / cell);
    if (i < 0 || j < 0 || i >= width || j >= height) return channel * 128;
    const page = pages[(j >> 6) * columns + (i >> 6)];
    return page ? zones[zone(page, i & 63, j & 63) + channel] : channel * 128;
  }
  function sample(field: Uint8Array, x: number, z: number) {
    const u = (x - left) / cell,
      v = (z - lo) / cell,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 0 || i >= width - 1 || j < 0 || j >= height - 1) return 0;
    const a = u - i,
      b = v - j,
      k = index(i, j);
    return a + b < 1
      ? field[k] * (1 - a - b) + a * field[index(i + 1, j)] + b * field[index(i, j + 1)]
      : (a + b - 1) * field[index(i + 1, j + 1)] +
          (1 - a) * field[index(i, j + 1)] +
          (1 - b) * field[index(i + 1, j)];
  }
  return {
    left,
    lo,
    width,
    height,
    zones,
    side,
    pages,
    columns,
    rows,
    size,
    habitat,
    woodland: (x: number, z: number) => habitat(x, z, 0) === 255,
    bytes: 3 * length + zones.byteLength + pages.byteLength,
    cell,
    elevation: (x: number, z: number) => sample(rise, x, z) / 500,
    shoreline: (x: number, z: number) => sample(distance, x, z) / 255,
    density: (x: number, z: number) => sample(cover, x, z) / 255,
  };
}
