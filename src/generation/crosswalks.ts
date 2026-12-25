import type { Point, Site } from "./geography.ts";
import type { Neighborhood } from "./neighborhood.ts";
import { crossingOffset, type streetGrid } from "./grid.ts";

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
        const x = a + s * (w + crossingOffset),
          z = b + s * (h + crossingOffset);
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
      return Math.abs(u * p.dz - v * p.dx) < 4.2 && Math.abs(u * p.dx + v * p.dz) < p.half + 3;
    });
  }

  // Parallel crossings on opposite sides of a wide junction establish
  // the approach direction. Leave larger divided roads to their corridors.
  function approaches(place: (site: Site) => boolean) {
    const stops: Crossing[] = [];
    for (const { x, z, dx, dz, half } of spans) {
      if (half < 8 || half > 12) continue;
      const mate = spans.find((p) => {
        const u = p.x - x,
          v = p.z - z,
          gap = Math.abs(u * dz - v * dx);
        return (
          gap > 12 &&
          gap < 44 &&
          Math.abs(p.half - half) < 1 &&
          Math.abs(u * dx + v * dz) < 3 &&
          Math.abs(p.dx * dx + p.dz * dz) > 0.97
        );
      });
      if (!mate) continue;
      const side = Math.sign((mate.x - x) * dz - (mate.z - z) * dx);
      // Inward from the right curb, perpendicular to incoming traffic.
      const nx = side * dx,
        nz = side * dz;
      const point = (back: number, out: number): Point => [
        x - nz * back - nx * out,
        z + nx * back - nz * out,
      ];
      stops.push([point(3, half - 1.5), point(3, 0)]);
      for (const back of [5, 5.75, 6.5, 7.25, 8, 8.75, 9.5]) {
        let edge = half - 1.5;
        if (!onRoad(...point(back, edge))) continue;
        while (edge < half + 3 && onRoad(...point(back, edge))) edge += 0.2;
        if (edge >= half + 3) continue;
        const [u, v] = point(back, edge + 0.65);
        if (place({ kind: "signal", x: u, z: v, radius: 0, angle: Math.atan2(nx, nz) })) break;
      }
    }
    return stops;
  }
  // A marked crossing can have a refuge or no parallel mate. Trace the
  // actual curb on each bank before fitting a short pedestrian standard.
  function pedestrians(place: (site: Site) => boolean, sites: Site[]) {
    const controls = sites.filter((s) => s.kind === "signal" || s.kind === "junction");
    for (const { x, z, dx, dz, half } of spans) {
      if (half < 8) continue;
      for (const side of [-1, 1]) {
        const nx = dx * side,
          nz = dz * side;
        const a = x - nx * half,
          b = z - nz * half;
        if (controls.some((s) => Math.hypot(s.x - a, s.z - b) < 9)) continue;
        for (const along of [2.25, -2.25, 3, -3]) {
          const u = a + along * nz,
            v = b - along * nx;
          let out = -1.6;
          if (!onRoad(u - nx * out, v - nz * out)) continue;
          while (out < 2.6 && onRoad(u - nx * out, v - nz * out)) out += 0.16;
          if (out >= 2.6) continue;
          const site = {
            kind: "pedestrianSignal",
            x: u - nx * (out + 0.59),
            z: v - nz * (out + 0.59),
            radius: 0,
            angle: Math.atan2(nx, nz),
          };
          if (place(site)) {
            controls.push(site);
            break;
          }
        }
      }
    }
  }
  return { lines, blocksParking, approaches, pedestrians };
}
