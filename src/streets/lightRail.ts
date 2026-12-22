import type { Landmark } from "../generation/neighborhood.ts";
import type { Point } from "../generation/geography.ts";
import { finish, frame, type Batch } from "../render/geometry.ts";
import { panelUV } from "../render/signs.ts";

type Alignment = {
  id: string;
  name: string;
  start: Point;
  end: Point;
  // Distances along the median in metres. Crossings are flush with asphalt.
  incline: number;
  crossings: [number, number][];
  platform: [number, number];
  panel: number;
};
const iron = 0x303735,
  concrete = 0xa6a096,
  green = 0x10533e;
const gauge = 1.435,
  spacing = 1.96;

export function lightRail({
  id,
  name,
  start,
  end,
  incline,
  crossings,
  platform: [lo, hi],
  panel,
}: Alignment): Landmark {
  const [x, z] = start,
    length = Math.hypot(end[0] - x, end[1] - z);
  const dx = (end[0] - x) / length,
    dz = (end[1] - z) / length;
  const point = (u: number, d: number): Point => [x + dx * u + dz * d, z + dz * u - dx * d];
  const strip = (l: number, r: number, w: number) => [
    [point(l, -w), point(r, -w), point(r, w), point(l, w)],
  ];
  const crossing = (u: number) => crossings.some(([a, b]) => u >= a && u <= b);
  const rise = (u: number) => (incline ? Math.min(0, 6.1 * (u / incline - 1)) : 0);
  const platform = (u: number) => u >= lo && u <= hi;
  const height = (u: number) => -0.14 + 0.39 * Math.min(1, (u - lo) / 5, (hi - u) / 5);
  const stop = point((lo + hi) / 2, 0);
  return {
    id,
    name,
    anchor: point(length / 2, 0),
    viewDistance: Math.max(550, length + 180),
    transit: {
      a: start,
      b: end,
      stop,
      cut: incline ? strip(0, incline, 4.2) : [],
      median: strip(0, length, 6.9),
    },
    support(px, pz) {
      const u = (px - x) * dx + (pz - z) * dz,
        d = Math.abs((px - x) * dz - (pz - z) * dx);
      if (u < 0 || u > length || d > 7.2) return;
      if (crossing(u)) return -0.14;
      if (platform(u) && d >= 3.55 && d <= 7.15) return height(u);
      if (d < 4.5) return null;
    },
    asset(b) {
      const f = frame(b, start, end);
      const { box, at } = f;
      function bar(
        l: number,
        r: number,
        y: number,
        h: number,
        c: number,
        w: number,
        color: number,
        kind: number,
      ) {
        box(l, r, y, h, c - w / 2, c + w / 2, color, kind);
      }
      const cuts = [...new Set([0, incline, lo, hi, length, ...crossings.flat()])].sort(
        (a, b) => a - b,
      );
      for (let j = 1; j < cuts.length; j++) {
        const a = cuts[j - 1],
          c = cuts[j],
          mid = (a + c) / 2;
        const start = b.positions.length;
        if (!crossing(mid)) {
          box(a, c, -0.33, -0.112, -4.25, 4.25, 0x6d665c, finish.granite);
          for (let u = Math.ceil(a / 0.67) * 0.67; u < c - 0.22; u += 0.67)
            for (const side of [-1, 1])
              bar(u, u + 0.21, -0.113, -0.065, side * spacing, 2.66, 0x675244, finish.timber);
        }
        for (const side of [-1, 1])
          for (const offset of [-gauge / 2, gauge / 2]) {
            const center = side * spacing + offset;
            bar(
              a,
              c,
              crossing(mid) ? -0.143 : -0.07,
              crossing(mid) ? -0.128 : 0.007,
              center,
              0.15,
              0x46352c,
              finish.metal,
            );
            bar(
              a,
              c,
              crossing(mid) ? -0.13 : 0.007,
              crossing(mid) ? -0.119 : 0.038,
              center,
              0.072,
              0xbbb7ae,
              finish.chrome,
            );
          }
        if (mid < incline) {
          for (let k = start; k < b.positions.length; k += 3)
            b.positions[k + 1] += rise((b.positions[k] - x) * dx + (-b.positions[k + 2] - z) * dz);
        }
        if (crossing(mid) || platform(mid)) continue;
        for (const s of [-1, 1]) {
          bar(
            a,
            c,
            mid < incline ? -6.6 : -0.22,
            mid < incline ? 0.58 : 0.08,
            s * 4.26,
            0.46,
            concrete,
            finish.concrete,
          );
          const base = mid < incline ? 0.58 : 0.08;
          for (let u = a; u < c; u += 2.6)
            bar(u, u + 0.065, base, base + 0.93, s * 4.25, 0.075, iron, finish.metal);
          for (const y of [base + 0.42, base + 0.9])
            bar(a, c, y, y + 0.06, s * 4.25, 0.07, iron, finish.metal);
        }
      }
      if (incline) {
        box(-0.08, 0.02, -6.6, -0.34, -4.25, 4.25, 0x080a0c);
        box(-0.7, 0.32, -0.48, 0.65, -4.53, 4.53, concrete, finish.concrete);
        box(-0.62, 0.24, 0.65, 1.63, -4.44, 4.44, iron, finish.metal);
      }
      for (const side of [-1, 1]) {
        for (const [a, c] of [
          [lo, lo + 5],
          [lo + 5, hi - 5],
          [hi - 5, hi],
        ]) {
          const first = b.positions.length;
          bar(a, c, -0.3, 0.25, side * 5.35, 3.6, concrete, finish.concrete);
          bar(a, c, 0.25, 0.266, side * 3.88, 0.58, 0xdcb22c, finish.paint);
          for (let k = first; k < b.positions.length; k += 3) {
            const u = (b.positions[k] - x) * dx + (-b.positions[k + 2] - z) * dz;
            b.positions[k + 1] += height(u) - 0.25;
          }
        }
        for (let u = lo + 5; u < hi - 5; u += 2.4) {
          bar(u, u + 0.065, 0.25, 1.36, side * 7.05, 0.08, iron, finish.metal);
          for (const y of [0.6, 1.3])
            bar(u, Math.min(hi - 5, u + 2.4), y, y + 0.055, side * 7.05, 0.065, iron, finish.metal);
        }
        for (const u of [lo + 14, hi - 14]) roundel(b, f, u, side * 6.53);
        shelter(b, f, (lo + hi) / 2 + side * 14, side, panel);
      }
      // Contact and messenger pairs share an exact attachment at each mast.
      for (let u = 0; u < length;) {
        let v = Math.min(length, u + 28);
        for (const [a, c] of crossings) if (v >= a - 1 && v <= c + 1) v = Math.min(length, c + 2);
        const y = rise(u);
        if (u > 0) {
          bar(u - 0.12, u + 0.12, y - 0.16, y + 6.45, 0, 0.21, iron, finish.metal);
          box(u - 0.065, u + 0.065, y + 5.95, y + 6.09, -2.65, 2.65, iron, finish.metal);
        }
        for (const s of [-1, 1]) {
          const d = s * spacing;
          for (const h of [5.13, 6]) {
            const a = h + y,
              c = h + rise(v);
            b.quad(at(u, a, d), at(v, c, d), at(v, c + 0.036, d), at(u, a + 0.036, d), iron);
            b.quad(
              at(u, a, d - 0.018),
              at(v, c, d - 0.018),
              at(v, c, d + 0.018),
              at(u, a, d + 0.018),
              iron,
            );
          }
          if (u > 0) bar(u - 0.035, u + 0.035, y + 5.13, y + 6, d, 0.07, iron, finish.metal);
        }
        u = v;
      }
    },
  };
}

type Face = ReturnType<typeof frame>;
function roundel(b: Batch, { at, box }: Face, u: number, d: number) {
  box(u - 0.065, u + 0.065, 0.25, 3.46, d - 0.07, d + 0.07, iron, finish.metal);
  for (const s of [-1, 1]) {
    for (const [r, color, t] of [
      [0.48, 0x111313, 0.08],
      [0.425, 0xfffdf4, 0.09],
    ]) {
      const p = (i: number) =>
        at(
          u + r * Math.cos((i * Math.PI) / 16),
          3.31 + r * Math.sin((i * Math.PI) / 16),
          d + s * t,
        );
      const center = at(u, 3.31, d + s * t);
      for (let i = 0; i < 32; i++) b.quad(center, p(i), p(i + 1), center, color);
    }
  }
  box(u - 0.28, u + 0.28, 3.46, 3.58, d - 0.105, d + 0.105, 0x121514);
  box(u - 0.066, u + 0.066, 3.03, 3.47, d - 0.105, d + 0.105, 0x121514);
}
function shelter(b: Batch, { at, box }: Face, u: number, s: number, panel: number) {
  const d = s * 5.65;
  for (let i = -6; i <= 6; i += 3) {
    box(
      u + i - 0.07,
      u + i + 0.07,
      0.25,
      3.18,
      d + s * 1.09 - 0.07,
      d + s * 1.09 + 0.07,
      green,
      finish.metal,
    );
    box(u + i - 0.07, u + i + 0.07, 2.97, 3.12, d - 1.22, d + 1.22, green, finish.metal);
    if (i < 6)
      box(
        u + i,
        u + i + 3,
        0.56,
        2.83,
        d + s * 1.09 - 0.02,
        d + s * 1.09 + 0.02,
        0x647979,
        finish.glass,
      );
  }
  for (let i = -6; i < 6; i++)
    box(u + i, u + i + 0.985, 3.12, 3.24, d - 1.29, d + 1.29, 0x576e65, finish.metal);
  box(u - 6.1, u + 6.1, 2.72, 3.18, d - 1.31, d + 1.31, green, finish.metal);
  for (const side of [-1, 1]) {
    const p = (x: number, y: number) => at(u + x * side, y, d + side * 1.32);
    b.quad(p(-2.7, 2.74), p(2.7, 2.74), p(2.7, 3.15), p(-2.7, 3.15), 0xffffff, 14);
    panelUV(b, panel);
  }
  for (let i = -4; i <= 4; i += 4) {
    const x = u + i;
    for (const a of [-0.95, 0.95])
      box(x + a - 0.05, x + a + 0.05, 0.25, 0.69, d - 0.1, d + 0.36, iron);
    for (let j = 0; j < 5; j++)
      box(
        x - 1.34,
        x + 1.34,
        0.68,
        0.755,
        d - 0.16 + j * 0.106,
        d - 0.07 + j * 0.106,
        0x945b36,
        finish.wood,
      );
  }
}
