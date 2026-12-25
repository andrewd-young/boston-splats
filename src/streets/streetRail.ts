import { xyz, type Point } from "../generation/geography.ts";
import type { Landmark } from "../generation/neighborhood.ts";
import { finish, frame } from "../render/geometry.ts";
import {
  contactHeight,
  messengerHeight,
  embedded,
  overhead,
  roundel,
  spacing,
} from "./lightRail.ts";

interface StreetRail {
  axis: Point[];
  // Start of the last reserved section, which sets the first joint.
  approach: Point;
  stops: Point[];
  name: string;
  // Distance from the axis to the poles beside each segment.
  poles: (segment: number) => number;
}

function normal([x, z]: Point, [u, v]: Point): Point {
  const length = Math.hypot(u - x, v - z);
  return [(v - z) / length, (x - u) / length];
}
// Embed both tracks in a shared carriageway, with span wires between curb poles.
export function streetRail({ axis, approach, stops, name, poles }: StreetRail): Landmark[] {
  // Square the first joint to the reservation so both sets of rails share it.
  const offsets = axis.map((p, i) =>
    i ? normal(axis[i - 1], axis[i + 1] ?? p) : normal(approach, p),
  );
  return axis.slice(1).map((end, i) => {
    const a = axis[i],
      length = Math.hypot(end[0] - a[0], end[1] - a[1]);
    return {
      id: "street-track-" + i,
      name,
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
            embedded(batch, at, l, r, center);
          }
        }
        const f = frame(batch, a, end);
        const spans = Math.ceil(length / 31);
        for (let j = 0; j <= spans; j++) {
          const u = (length * j) / spans;
          if (j < spans) {
            for (const s of [-1, 1])
              overhead(batch, at, at, u, (length * (j + 1)) / spans, s * spacing);
          } else if (i + 2 < axis.length) continue;
          const d = poles(i);
          // Align the cross span and hangers with the same interpolated offsets.
          const p = at(u, 0, 0),
            q = at(u, 0, 1);
          const support = frame(batch, [p[0], -p[2]], [p[0] + q[2] - p[2], -p[2] + q[0] - p[0]]);
          for (const s of [-1, 1])
            support.box(
              -0.075,
              0.075,
              -0.22,
              6.12,
              s * d - 0.075,
              s * d + 0.075,
              0x363b39,
              finish.metal,
            );
          // Sample the grade at each hanger, not just at the two poles.
          const joints = [-d, -spacing, spacing, d];
          for (let k = 1; k < joints.length; k++)
            support.box(
              -0.02,
              0.02,
              messengerHeight - 0.02,
              messengerHeight + 0.02,
              joints[k - 1],
              joints[k],
              0x303333,
            );
          for (const s of [-1, 1])
            support.box(
              -0.026,
              0.026,
              contactHeight,
              messengerHeight + 0.02,
              s * spacing - 0.026,
              s * spacing + 0.026,
              0x343535,
            );
        }
        if (stops.some(([x, z]) => x === a[0] && z === a[1]))
          for (const s of [-1, 1]) roundel(batch, f, 0, s * 8.65, 0);
      },
    };
  });
}
