import type { Point } from "./geography.ts";
import type { Neighborhood } from "./neighborhood.ts";
import type { streetGrid } from "./grid.ts";

type Crossing = [Point, Point];

// Prefer authored layouts (station platforms, split avenues), then the
// orthogonal grid. Surveyed approaches fill missing legs and skew junctions.
export function planCrosswalks(
  profile: Neighborhood,
  rows: string[][],
  { avenues, crosses }: Pick<ReturnType<typeof streetGrid>, "avenues" | "crosses">,
  onRoad: (x: number, z: number) => boolean,
) {
  const lines: Crossing[] = [];
  const spans: { x: number; z: number; dx: number; dz: number; half: number }[] = [];
  function add([a, b]: Crossing) {
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 2 || !onRoad(x, z)) return;
    const dx = (b[0] - a[0]) / length,
      dz = (b[1] - a[1]) / length;
    if (
      spans.some(
        (p) =>
          Math.abs(p.x - x) < 5 && Math.abs(p.z - z) < 5 && Math.abs(p.dx * dx + p.dz * dz) > 0.85,
      )
    )
      return;
    spans.push({ x, z, dx, dz, half: length / 2 });
    lines.push([a, b]);
  }
  for (const place of profile.landmarks ?? []) place.crosswalks?.forEach(add);
  profile.crosswalks?.forEach(add);
  for (const { u: a, w } of avenues)
    for (const { u: b, w: h } of crosses)
      for (const s of [-1, 1]) {
        const x = a + s * (w + 2.5),
          z = b + s * (h + 2.5);
        add([
          [x, b - h],
          [x, b + h],
        ]);
        add([
          [a - w, z],
          [a + w, z],
        ]);
      }
  for (const [kind, ...args] of rows)
    if (kind === "crosswalk") {
      const [x, z, u, v] = args.map(Number);
      add([
        [x, z],
        [u, v],
      ]);
    }
  function blocksParking(x: number, z: number) {
    return spans.some((p) => {
      const u = x - p.x,
        v = z - p.z;
      return Math.abs(u * p.dz - v * p.dx) < 4.2 && Math.abs(u * p.dx + v * p.dz) < p.half + 1;
    });
  }
  return { lines, blocksParking };
}
