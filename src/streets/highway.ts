import { crossings } from "../generation/crossings.ts";
import { deck, xyz, type Point, type Span } from "../generation/geography.ts";
import type { Landmark } from "../generation/neighborhood.ts";
import { finish, frame } from "../render/geometry.ts";

type Highway = {
  id: string;
  name: string;
  axis: Point[];
  width: number;
  lanes: number;
  drop?: number;
  descent?: number;
  bridge?: number[];
  rise?: number;
  greenRail?: boolean;
};
const steel = 0x545658,
  concrete = 0xa59d8d,
  green = 0x2d514c;
function edge(s: Span, d: number, end = false): Point {
  const [x, z] = end ? s.b : s.a,
    [nx, nz] = end ? s.nb : s.na;
  return [x + nx * d, z + nz * d];
}

// Reuse the walking deck's bend normals. Station distances also control the
// slope, the ends of the cover and the dash phase across segment joins.
export function highway(spec: Highway): Landmark {
  const {
    id,
    name,
    axis,
    width: w,
    lanes,
    drop = 0,
    descent = 0,
    bridge,
    rise = 0,
    greenRail,
  } = spec;
  const spans = crossings(
    axis.slice(1).map((b, i) => ({ a: axis[i], b, width: w, start: 0, end: 0 })),
    18,
  );
  const last = spans[spans.length - 1],
    length = last.distance + last.length;
  const anchor = spans[Math.floor(spans.length / 2)].a;
  const [l, r] = bridge ?? [descent > 0 ? length : 0, descent > 0 ? length : 0];
  function level(u: number) {
    if (rise) return -0.14 + (rise + 0.14) * Math.min(1, u / 58, (length - u) / 58);
    if (bridge) return -0.14 - drop * Math.min(1, u / l, (length - u) / (length - r));
    if (!drop) return -0.14;
    return -0.14 - drop * Math.max(0, 1 - (descent > 0 ? length - u : u) / Math.abs(descent));
  }
  // Break spans at every grade change, including both bridge abutments.
  const parts: Span[] = [];
  for (const s of spans) {
    const start = s.distance,
      end = start + s.length;
    const breaks = [
      start,
      ...(rise
        ? [58, length - 58]
        : bridge
          ? [l, r]
          : [descent > 0 ? length - descent : -descent]
      ).filter((u) => u > start && u < end),
      end,
    ];
    const mix = (a: Point, b: Point, u: number): Point => [
      a[0] + ((b[0] - a[0]) * (u - start)) / s.length,
      a[1] + ((b[1] - a[1]) * (u - start)) / s.length,
    ];
    for (let i = 1; i < breaks.length; i++) {
      const u = breaks[i - 1],
        v = breaks[i];
      parts.push({
        ...s,
        distance: u,
        length: v - u,
        start: level(u),
        end: level(v),
        a: mix(s.a, s.b, u),
        b: mix(s.a, s.b, v),
        na: mix(s.na, s.nb, u),
        nb: mix(s.na, s.nb, v),
      });
    }
  }
  const open = (s: Span) =>
    drop > 0 && Math.min(s.start, s.end) < -0.141 && !(bridge && s.distance >= l && s.distance < r);
  // Trace one ring per ramp, excluding the street deck above a covered section.
  const excavations: Point[][][] = [];
  for (let i = 0; i < parts.length; i++) {
    if (!open(parts[i])) continue;
    const left = [edge(parts[i], -w)],
      right = [edge(parts[i], w)];
    do {
      left.push(edge(parts[i], -w, true));
      right.push(edge(parts[i], w, true));
      i++;
    } while (i < parts.length && open(parts[i]));
    excavations.push([
      [...left, ...right.reverse()].map(([x, z]) => [
        Math.round(x * 100) / 100,
        Math.round(z * 100) / 100,
      ]),
    ]);
  }
  return {
    id,
    name,
    anchor,
    viewDistance: Math.max(...axis.map(([x, z]) => Math.hypot(x - anchor[0], z - anchor[1]))) + 230,
    traffic: parts
      .filter((s) => !(bridge && s.distance >= l && s.distance < r))
      .map(({ a, b }) => ({ a, b, lanes })),
    overhead: rise ? (x, z) => (deck(parts, x, z) ?? 0) > 1 : undefined,
    excavations,
    support(x, z, previous) {
      const y = deck(parts, x, z);
      if (y === undefined) return;
      if (rise) return previous !== undefined && Math.abs(previous - y) < 0.55 ? y : undefined;
      if (!drop || y >= -0.141) return;
      if (bridge && y <= -0.14 - drop + 0.001 && (previous === undefined || previous > -drop / 2))
        return;
      return y;
    },
    asset(batch, { onRoad }) {
      for (const s of parts) {
        const { length: n, distance: u } = s;
        const at = (k: number, d: number, h = 0) => {
          const t = k / n;
          const [x, z] = s.a,
            [X, Z] = s.b;
          return xyz(
            x + (X - x) * t + d * (s.na[0] + (s.nb[0] - s.na[0]) * t),
            s.start + t * (s.end - s.start) + h,
            z + (Z - z) * t + d * (s.na[1] + (s.nb[1] - s.na[1]) * t),
          );
        };
        const strip = (a: number, b: number, h: number, tint: number, kind: number, p = 0, q = n) =>
          batch.quad(at(p, b, h), at(q, b, h), at(q, a, h), at(p, a, h), tint, kind);
        const depressed = open(s),
          covered = bridge && u >= l && u < r;
        if (rise || depressed || covered) strip(-w, w, 0, 0x484849, finish.road);
        if (rise) {
          strip(w, -w, -0.9, 0x5c5851, finish.concrete);
          for (let k = 24 - (u % 24); k < n; k += 24) {
            const [x, y, z] = at(k, 0);
            if (
              y < 2 ||
              onRoad?.(x, -z) ||
              onRoad?.(x - 1, -z) ||
              onRoad?.(x + 1, -z) ||
              onRoad?.(x, -z - 1) ||
              onRoad?.(x, -z + 1)
            )
              continue;
            const f = frame(batch, [x - 1, -z], [x + 1, -z]);
            f.box(0, 2, -0.2, y - 1.8, -1, 1, concrete, finish.concrete);
            f.box(-w * 0.62, w * 0.62, y - 1.81, y - 1.28, -1, 1, concrete, finish.concrete);
          }
        }
        for (const side of [-1, 1]) {
          const d = side * (w - 0.32);
          strip(
            d - 0.075,
            d + 0.075,
            0.009,
            (greenRail ? side < 0 : side > 0) || bridge ? 0xdddbcf : 0xd9a649,
            finish.roadPaint,
          );
          const wall = side * w;
          if (depressed || rise || covered) {
            // Retaining walls face traffic, flyover fascias face outward.
            const reverse = rise ? side < 0 : side > 0;
            const a = reverse ? n : 0,
              b = reverse ? 0 : n;
            const top = (k: number) => (rise ? 0.73 : 0.24 - (k ? s.end : s.start));
            const base = rise ? -0.9 : 0;
            batch.quad(
              at(a, wall, base),
              at(b, wall, base),
              at(b, wall, top(b)),
              at(a, wall, top(a)),
              concrete,
              finish.concrete,
            );
            if (rise)
              strip(
                wall - (side > 0 ? 0.32 : 0),
                wall + (side < 0 ? 0.32 : 0),
                0.73,
                concrete,
                finish.concrete,
              );
          }
          if (covered || rise) continue;
          const a = edge(s, wall),
            b = edge(s, wall, true);
          const f = frame(batch, a, b);
          const fence = depressed || (greenRail && side < 0);
          if (fence) {
            f.box(0, f.length, 0.01, 0.23, -0.1, 0.1, concrete, finish.concrete);
            f.box(0, f.length, 1.06, 1.13, -0.04, 0.04, green, finish.metal);
            for (let x = 0; x < f.length; x += 0.18)
              f.face(x, x + 0.026, 0.2, 1.08, 0, green, finish.metal);
          } else if (side === -1) {
            f.box(0, f.length, 0.29, 0.48, -0.07, 0.07, 0x958f83, finish.metal);
            for (let x = 0; x < f.length; x += 3.6)
              f.box(x, x + 0.08, -0.16, 0.5, -0.06, 0.06, steel, finish.metal);
          }
        }
        for (let j = 1; j < lanes; j++) {
          const d = (j / lanes - 0.5) * (2 * w - 1);
          if (((rise && lanes === 4) || bridge) && j === lanes / 2) {
            for (const delta of [-0.14, 0.14])
              strip(d + delta - 0.06, d + delta + 0.06, 0.012, 0xe1ac40, finish.roadPaint);
            continue;
          }
          for (let k = -(u % 12); k < n; k += 12)
            if (k + 3.6 > 0)
              strip(
                d - 0.075,
                d + 0.075,
                0.012,
                0xe3dfd5,
                finish.roadPaint,
                Math.max(0, k),
                Math.min(n, k + 3.6),
              );
        }
        if (covered) strip(w, -w, drop - 0.7, 0x635f55, finish.concrete);
      }
      if (drop) {
        for (const k of bridge ? [l, r] : [descent > 0 ? length : 0]) {
          const s = parts.find((p) => p.distance === k) ?? parts[parts.length - 1];
          const f = frame(batch, edge(s, -w, k === length), edge(s, w, k === length));
          f.box(0, f.length, -0.94, 0.38, -0.21, 0.21, concrete, finish.concrete);
          f.box(0, f.length, 0.98, 1.06, -0.04, 0.04, green, finish.metal);
          for (let u = 0; u < f.length; u += 0.16) f.face(u, u + 0.023, 0.36, 1, 0, green);
          if (!bridge) {
            f.face(0, f.length, -drop - 0.16, -0.9, 0, 0x16191a);
            f.box(0, f.length, -1.03, -0.91, -2, 2, steel);
          }
        }
      }
    },
  };
}
