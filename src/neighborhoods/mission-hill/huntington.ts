import { xyz, type Point } from "../../generation/geography.ts";
import type { Landmark, TransitRoute } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { gauge, rail, roundel, spacing } from "../../streets/lightRail.ts";
import { green } from "../transit.ts";
import median from "../../../data/mission-hill/rail.json" with { type: "json" };

// The E branch leaves its reservation here. Follow the carriageway through
// the bends, with both tracks embedded in the same road the viewer crosses.
const fenwood: Point = [847, -2878],
  missionPark: Point = [791, -3170];
const axis: Point[] = [
  median.at(-1) as Point,
  [825, -2795],
  [831, -2822],
  [839, -2849],
  fenwood,
  [853, -2903],
  [857, -2918],
  [859, -2935],
  [859, -2951],
  [857, -2961],
  [852, -2981],
  [830, -3046],
  [808, -3102],
  [802, -3120],
  [798, -3137],
  missionPark,
  [785, -3190],
  [784, -3208],
  [784, -3224],
  [786, -3235],
  [796, -3278],
  [801, -3297],
];
export const streetRoute: TransitRoute = {
  color: green,
  underground: false,
  points: axis,
  stops: [
    ["Fenwood Road", fenwood],
    ["Mission Park", missionPark],
  ],
};
function normal([x, z]: Point, [u, v]: Point): Point {
  const length = Math.hypot(u - x, v - z);
  return [(v - z) / length, (x - u) / length];
}
const offsets = axis.map((p, i) => normal(axis[i - 1] ?? p, axis[i + 1] ?? p));
export const streetTracks: Landmark[] = axis.slice(1).map((end, i) => {
  const a = axis[i],
    length = Math.hypot(end[0] - a[0], end[1] - a[1]);
  return {
    id: "street-track-" + i,
    name: "Huntington Avenue",
    anchor: a,
    asset(batch) {
      const at = (u: number, y: number, d: number) => {
        const t = u / length;
        const coord = (k: number) =>
          (1 - t) * (a[k] + d * offsets[i][k]) + t * (end[k] + d * offsets[i + 1][k]);
        return xyz(coord(0), y, coord(1));
      };
      const n = Math.ceil(length / 3);
      for (const side of [-1, 1]) {
        const center = side * spacing;
        for (let j = 0; j < n; j++) {
          const l = (length * j) / n,
            r = (length * (j + 1)) / n;
          for (const d of [center - gauge / 2, center + gauge / 2]) {
            batch.quad(
              at(l, -0.132, d - 0.12),
              at(r, -0.132, d - 0.12),
              at(r, -0.132, d + 0.12),
              at(l, -0.132, d + 0.12),
              0x383837,
              finish.rubber,
            );
            rail(batch, at, l, r, d, 0.15);
          }
        }
        batch.quad(
          at(0, 5.13, center),
          at(length, 5.13, center),
          at(length, 5.17, center),
          at(0, 5.17, center),
          0x333432,
        );
      }
      const f = frame(batch, a, end);
      for (let j = 0; j < Math.ceil(length / 31); j++) {
        if (i === 0 && j === 0) continue;
        const u = (length * j) / Math.ceil(length / 31),
          d = i < 3 ? 14.9 : 8.05;
        for (const s of [-1, 1])
          f.box(
            u - 0.075,
            u + 0.075,
            -0.22,
            6.12,
            s * d - 0.075,
            s * d + 0.075,
            0x363b39,
            finish.metal,
          );
        f.box(u - 0.02, u + 0.02, 5.86, 5.9, -d, d, 0x303333);
        for (const s of [-1, 1])
          f.box(
            u - 0.026,
            u + 0.026,
            5.13,
            5.9,
            s * spacing - 0.026,
            s * spacing + 0.026,
            0x343535,
          );
      }
      if (streetRoute.stops.some(([, p]) => p === a))
        for (const s of [-1, 1]) roundel(batch, f, 0, s * 8.65, 0);
    },
  };
});
