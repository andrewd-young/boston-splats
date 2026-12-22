import type { Polygon } from "polygon-clipping";
import type { Point, Site } from "../generation/geography.ts";
import type { Landmark } from "../generation/neighborhood.ts";
import { finish, frame, type Batch } from "../render/geometry.ts";

// Distances along a mapped centreline and signed offsets across it, in metres.
export type Range = [number, number];
export type Corridor = {
  start: Point;
  end: Point;
  crossings: Range[];
  verge?: Range;
  busBike?: { width: number; edge: number };
};
export function corridor({ start, end, crossings, verge, busBike }: Corridor) {
  const [x, z] = start,
    length = Math.hypot(end[0] - x, end[1] - z);
  const dx = (end[0] - x) / length,
    dz = (end[1] - z) / length;
  const point = (u: number, d: number): Point => [x + dx * u + dz * d, z + dz * u - dx * d];
  const along = (px: number, pz: number) => (px - x) * dx + (pz - z) * dz;
  const across = (px: number, pz: number) => (px - x) * dz - (pz - z) * dx;
  const band = (a: number, b: number, l: number, r: number): Polygon => [
    [point(a, l), point(b, l), point(b, r), point(a, r)],
  ];
  const crossing = (u: number) => crossings.some(([a, b]) => u >= a && u <= b);
  const breaks = (...extra: number[]) =>
    [...new Set([0, length, ...crossings.flat(), ...extra])].sort((a, b) => a - b);
  const lawns: Polygon[] = [],
    sites: Site[] = [],
    cuts: Polygon[] = [];
  function plant(a: number, b: number) {
    if (!verge || b - a < 6) return;
    const [inner, outer] = verge;
    for (const s of inner === 0 ? [1] : [-1, 1]) {
      lawns.push(band(a + 1, b - 1, inner === 0 ? -outer : s * inner, s * outer));
      for (let u = a + 6; u < b - 4; u += 10) {
        const [x, z] = point(u, inner === 0 ? 0 : (s * (inner + outer)) / 2);
        const lamp = (u - a - 6) % 30 === 10;
        sites.push({
          x,
          z,
          kind: lamp ? "globe" : "tree",
          radius: lamp ? 0 : Math.min(2.4, outer - inner),
        });
      }
    }
  }
  function lanes(
    batch: Batch,
    onRoad: (x: number, z: number) => boolean,
    roadLevel: (x: number) => number,
  ) {
    if (!busBike) return;
    const { at } = frame(batch, start, end);
    const nominal = busBike.edge;
    const limits = breaks();
    for (let i = 1; i < limits.length; i++) {
      const a = limits[i - 1],
        b = limits[i];
      if (crossing((a + b) / 2)) continue;
      for (const s of [-1, 1]) {
        // Fit both carriageways independently. Bound the curb search so
        // that a side street cannot pull a lane across the intersection.
        function curb(u: number) {
          let lo = nominal - 3,
            hi = nominal + 2;
          if (!onRoad(...point(u, s * lo))) return NaN;
          for (let j = 0; j < 8; j++) {
            const mid = (lo + hi) / 2;
            if (onRoad(...point(u, s * mid))) lo = mid;
            else hi = mid;
          }
          return lo - 0.12;
        }
        function paint(u: number, d: number, y: number) {
          const p = at(u, y, s * d);
          p[1] += roadLevel(p[0]);
          return p;
        }
        const width = busBike.width;
        let edge = curb(a);
        for (let l = a; l < b; l += 4) {
          const r = Math.min(b, l + 4),
            next = curb(r);
          if (!Number.isFinite(edge + next)) {
            edge = next;
            continue;
          }
          function stripe(
            left: number,
            right: number,
            w: number,
            y: number,
            color: number,
            kind: number = finish.paint,
          ) {
            batch.quad(
              paint(l, left, y),
              paint(r, right, y),
              paint(r, right + w, y),
              paint(l, left + w, y),
              color,
              kind,
            );
          }
          stripe(edge - width, next - width, width, 0.006, 0x984e45, finish.coloredAsphalt);
          stripe(edge - width, next - width, 0.14, 0.011, 0xdcd8c8);
          if (verge) stripe(verge[1] + 0.21, verge[1] + 0.21, 0.11, 0.006, 0xd5ac44);
          edge = next;
        }
        for (let u = a + 21; u < b - 6; u += 45) {
          const center = curb(u) - width / 2;
          if (!Number.isFinite(center)) continue;
          const p = (v: number, d: number) => paint(u + s * v, center + d, 0.014);
          function stroke(l: number, d: number, r: number, e: number) {
            const k = 0.045 / Math.hypot(r - l, e - d),
              h = (e - d) * k,
              w = (l - r) * k;
            batch.quad(
              p(l - h, d - w),
              p(r - h, e - w),
              p(r + h, e + w),
              p(l + h, d + w),
              0xe1dbca,
            );
          }
          for (const c of [-0.68, 0.68]) {
            const wheel = (i: number) =>
              [
                c + 0.39 * Math.cos((i * Math.PI) / 7),
                0.14 + 0.39 * Math.sin((i * Math.PI) / 7),
              ] as Point;
            for (let i = 0; i < 14; i++) stroke(...wheel(i), ...wheel(i + 1));
          }
          stroke(-0.68, 0.14, -0.31, -0.39);
          stroke(-0.31, -0.39, 0, 0.14);
          stroke(0, 0.14, -0.68, 0.14);
          stroke(-0.31, -0.39, 0.42, -0.39);
          stroke(0.42, -0.39, 0, 0.14);
          stroke(0.68, 0.14, 0.31, -0.65);
          stroke(0.31, -0.65, 0.58, -0.65);
          stroke(-0.54, -0.54, -0.19, -0.54);
        }
      }
    }
  }
  return {
    length,
    point,
    along,
    across,
    band,
    crossing,
    breaks,
    plant,
    road: { lawns, sites, cuts, lanes },
  };
}

// Keep the silhouette of the posts but batch the slender ironwork as
// double-sided faces. Both road cuts and track reservations use this kit.
export function railing(
  { box, face }: ReturnType<typeof frame>,
  l: number,
  r: number,
  d: number,
  base: number,
  masonry = false,
) {
  const iron = 0x393937;
  for (const y of [base + 0.12, base + 0.87])
    box(l, r, y, y + 0.065, d - 0.05, d + 0.05, iron, finish.metal);
  const n = Math.ceil((r - l) / (masonry ? 4.8 : 2.6)),
    half = masonry ? 0.18 : 0.04;
  for (let i = 0; i <= n; i++) {
    const u = l + half + ((r - l - 2 * half) * i) / n;
    box(
      u - half,
      u + half,
      base - 0.02,
      base + (masonry ? 1.03 : 0.95),
      d - half,
      d + half,
      masonry ? 0xb4a68d : iron,
      masonry ? finish.stone : finish.metal,
    );
  }
  for (let u = l + 0.2; u < r - 0.03; u += 0.2)
    face(u, u + 0.028, base, base + 0.89, d, iron, finish.metal);
}

export function underpass(
  spec: Omit<Corridor, "crossings"> & {
    id: string;
    name: string;
    deck: Range;
    depth: number;
    halfWidth: number;
  },
): Landmark {
  const {
    start,
    end,
    deck: [a, b],
    depth,
    halfWidth: w,
    id,
    name,
  } = spec;
  const { length, point, along, across, band, road, plant } = corridor({
    ...spec,
    crossings: [spec.deck],
  });
  const level = (u: number) => -0.14 - depth * Math.min(1, u / a, (length - u) / (length - b));
  for (const [l, r] of [
    [0, a],
    [b, length],
  ]) {
    road.cuts.push(band(l, r, -w, w));
    plant(l, r);
  }
  return {
    id,
    name,
    road,
    anchor: point((a + b) / 2, 0),
    viewDistance: length + 300,
    support(x, z, previous) {
      const u = along(x, z),
        d = Math.abs(across(x, z));
      if (u < 0 || u > length || d > w + 0.45) return;
      if (u >= a && u <= b && (previous === undefined || previous > -depth / 2)) return -0.14;
      if (d >= w || d < 0.28) return null;
      return level(u);
    },
    asset(batch) {
      const f = frame(batch, start, end);
      const { box, at } = f;
      const stone = 0xb4a68d,
        iron = 0x393937;
      box(a, b, -0.84, -0.16, -w - 0.1, w + 0.1, 0x746e62, finish.concrete);
      for (const [l, r] of [
        [0, a],
        [a, b],
        [b, length],
      ]) {
        function strip(d: number, e: number, y: number, tint: number, kind: number) {
          batch.quad(
            at(l, level(l) + y, d),
            at(r, level(r) + y, d),
            at(r, level(r) + y, e),
            at(l, level(l) + y, e),
            tint,
            kind,
          );
        }
        strip(-w, w, 0, 0x494849, finish.road);
        const first = batch.positions.length;
        box(l, r, -0.1, 0.76, -0.27, 0.27, stone, finish.concrete);
        box(l, r, 0.76, 1.13, -0.055, 0.055, iron, finish.metal);
        for (let i = first; i < batch.positions.length; i += 3)
          batch.positions[i + 1] += level(along(batch.positions[i], -batch.positions[i + 2]));
        for (const s of [-1, 1]) {
          strip(0.5 * s, 0.62 * s, 0.009, 0xe1ac40, finish.paint);
          strip((w - 0.42) * s, (w - 0.3) * s, 0.009, 0xd8d6ca, finish.paint);
          const d = s * (w + 0.22);
          box(l, r, -depth - 0.35, -0.15, d - 0.22, d + 0.22, stone, finish.stone);
          if (l === a) continue;
          box(l, r, -0.17, 0.2, d - 0.23, d + 0.23, stone, finish.stone);
          box(l, r, 0.2, 0.29, d - 0.29, d + 0.29, 0xd8cbb2, finish.granite);
          railing(f, l, r, d, 0.27, true);
        }
      }
    },
  };
}

// A planted median can continue through blocks without rails or ramps.
export function boulevard(spec: Corridor & { id: string; name: string; verge: Range }): Landmark {
  const { point, length, plant, road, breaks, crossing } = corridor(spec);
  const limits = breaks();
  for (let i = 1; i < limits.length; i++) {
    const l = limits[i - 1],
      r = limits[i];
    if (!crossing((l + r) / 2)) plant(l, r);
  }
  return {
    id: spec.id,
    name: spec.name,
    anchor: point(length / 2, 0),
    road,
    asset(batch) {
      for (const [ring] of road.lawns)
        for (let j = 0; j < ring.length; j++) {
          const { box, length } = frame(batch, ring[j], ring[(j + 1) % ring.length]);
          box(0, length, -0.15, 0.24, -0.12, 0.12, 0x804637, finish.brick);
          box(0, length, 0.24, 0.3, -0.16, 0.16, 0xbab09f, finish.stone);
          box(0, length, 0.41, 0.46, -0.024, 0.024, 0x322f2b, finish.metal);
          for (let u = 0.1; u < length; u += 2.2)
            box(u, u + 0.04, 0.3, 0.42, -0.02, 0.02, 0x322f2b, finish.metal);
        }
    },
  };
}
