import type { Batch, Vector } from "../render/geometry.ts";
import { circle, sweep, type Face, type Paint, type Profile } from "./molding.ts";

// Rounded solids for fixtures, placed on one face of a wall.
type Range = [from: number, to: number];

// A box against the wall with eased front edges. The back stays open.
export function block(
  batch: Batch,
  face: Face,
  [left, right]: Range,
  [low, high]: Range,
  [near, far]: Range,
  paint: Paint,
  ease = 0.004,
) {
  const e = Math.min(ease, (high - low) / 3, (far - near) / 2);
  const profile: Profile = [
    [low, near],
    [low, far - e],
    [low + e * 0.3, far - e * 0.3],
    [low + e, far],
    [high - e, far],
    [high - e * 0.3, far - e * 0.3],
    [high, far - e],
    [high, near],
  ];
  sweep(
    batch,
    profile,
    (v, d) => face(left, v, d),
    (v, d) => face(right, v, d),
    paint,
  );
  for (const u of [left, right])
    batch.sheet(
      [
        [face(u, low, near), face(u, low, far)],
        [face(u, high, near), face(u, high, far)],
      ],
      (row, column) => [row * (high - low), column * (far - near)],
      paint.color,
      paint.surface,
    );
}

// A pipe or bar through a list of points.
export function tube(batch: Batch, points: Vector[], radius: number, paint: Paint, sides = 8) {
  // Carry one crosswise direction along the pipe, or its bends would twist it.
  let side: Vector = [1, 0, 0];
  const section = circle(sides);
  const rows = points.map((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const [x, y, z] = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (!i && Math.abs(x) > 0.9) side = [0, 1, 0];
    const along = side[0] * x + side[1] * y + side[2] * z;
    const [r, s, t] = (side = unit([
      side[0] - along * x,
      side[1] - along * y,
      side[2] - along * z,
    ]));
    const other: Vector = [y * t - z * s, z * r - x * t, x * s - y * r];
    return section.map(([c, k]): Vector => [
      p[0] + (r * c + other[0] * k) * radius,
      p[1] + (s * c + other[1] * k) * radius,
      p[2] + (t * c + other[2] * k) * radius,
    ]);
  });
  batch.sheet(rows, (row, column) => [row * 0.1, column * 0.01], paint.color, paint.surface);
}
function unit([x, y, z]: Vector): Vector {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}
// Points along a quarter or half turn between straight pieces.
export const arc = (from: number, to: number, steps = 6) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / steps;
    return [Math.cos(angle), Math.sin(angle)] as const;
  });

// One level of a molded vessel: its height, half sizes, center and squareness.
// Two is an ellipse. Larger numbers approach a rectangle.
export type Ring = [height: number, along: number, out: number, shift?: number, square?: number];
export function vessel(
  batch: Batch,
  face: Face,
  [u, d]: [number, number],
  rings: Ring[],
  paint: Paint,
  sides = 28,
) {
  const turn = circle(sides);
  batch.sheet(
    rings.map(([v, along, out, shift = 0, square = 2]) =>
      turn.map(([c, s]) => {
        // This spacing gathers points at the corners, where the outline turns.
        const [x, z] = [c, s].map((n) => Math.sign(n) * Math.abs(n) ** (2 / square));
        return face(u + x * along, v, d + shift + z * out);
      }),
    ),
    (row, column) => [row * 0.05, column * 0.05],
    paint.color,
    paint.surface,
  );
}
