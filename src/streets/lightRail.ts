import { tactile } from "./tactile.ts";
import type { Point } from "../generation/geography.ts";
import type { Landmark } from "../generation/neighborhood.ts";
import { corridor, railing, type Corridor } from "./corridor.ts";
import type { Polygon } from "polygon-clipping";
import { finish, frame, type Batch } from "../render/geometry.ts";
import { panelUV, timetable } from "../render/signs.ts";

// Distance along the section, then the offsets of the two edges.
export type Edges = [u: number, near: number, far: number][];
type Platform = {
  side: number;
  range: [number, number];
  // Whether each end ramps down to a walk or joins the next section.
  ends: [boolean, boolean];
  outer: number;
  shelter?: number;
};
type Alignment = Omit<Corridor, "verge" | "median" | "dividedEdge"> & {
  id: string;
  name: string;
  // Crossings are flush with asphalt. Each walk gives its station at the
  // track centre, then metres along per metre across.
  walks: [station: number, skew: number][];
  median: Edges;
  curbs: Edges;
  platforms?: Platform[];
  stop?: number;
  incline?: number;
  previous?: Point;
  canopy: number;
  panel?: number;
  color: string;
};
const iron = 0x303735,
  concrete = 0xa6a096;
export const gauge = 1.435,
  spacing = 1.78,
  contactHeight = 5.13,
  messengerHeight = 6;
// Edge of the fenced track bed, and of the boarding side of a platform.
const bed = 4.5,
  inner = 3.37;
// Rails stand proud of the asphalt by the same amount on both sides of a joint.
const sunk = 0.15,
  // Straight pieces must stay short enough to follow the hill.
  reach = 10;
const between = (edges: Edges) => (u: number, side: number) => {
  const i = Math.max(
    1,
    edges.findIndex((row, i) => i > 0 && row[0] >= u),
  );
  const [a, b] = [edges[i - 1], edges[u > edges.at(-1)![0] ? edges.length - 1 : i]];
  const k = side < 0 ? 1 : 2,
    t = b === a ? 0 : Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])));
  return a[k] + t * (b[k] - a[k]);
};

// Trace the foot, web and rounded head from one side to the other.
const section = [
  [0.075, -0.065],
  [0.075, -0.055],
  [0.009, -0.044],
  [0.009, -0.004],
  [0.036, 0.004],
  [0.036, 0.029],
  [0.029, 0.038],
  [-0.029, 0.038],
  [-0.036, 0.029],
  [-0.036, 0.004],
  [-0.009, -0.004],
  [-0.009, -0.044],
  [-0.075, -0.055],
  [-0.075, -0.065],
] as const;

export function rail(
  b: Batch,
  at: ReturnType<typeof frame>["at"],
  a: number,
  c: number,
  center: number,
  drop: number,
) {
  // Keep the crown flush with the crossing panels. UVs follow the
  // profile before the whole track is tilted down the portal incline.

  for (let i = 1; i < section.length; i++) {
    const [d, y] = section[i - 1],
      [e, h] = section[i];
    const top = y === h;
    const k = b.courses.length;
    b.quad(
      at(a, y - drop, center + d),
      at(c, y - drop, center + d),
      at(c, h - drop, center + e),
      at(a, h - drop, center + e),
      top ? 0xbab9b4 : 0x714633,
      top ? finish.railHead : finish.rail,
      a,
      c - a,
    );
    b.courses[k + 1] = b.courses[k + 4] = top ? d : center + y + Math.abs(d) * 0.35;
    b.courses[k + 7] = b.courses[k + 10] = top ? e : center + h + Math.abs(e) * 0.35;
  }
}

// Crossed strips keep both conductors visible from directly underneath.
// The two frames may differ at a bend, but adjacent spans share the same joint.
export function overhead(
  b: Batch,
  from: Face["at"],
  to: Face["at"],
  u: number,
  v: number,
  d: number,
  low = 0,
  high = 0,
) {
  for (const h of [contactHeight, messengerHeight]) {
    const a = h + low,
      c = h + high;
    b.quad(from(u, a, d), to(v, c, d), to(v, c + 0.036, d), from(u, a + 0.036, d), iron);
    b.quad(
      from(u, a, d - 0.018),
      to(v, c, d - 0.018),
      to(v, c, d + 0.018),
      from(u, a, d + 0.018),
      iron,
    );
  }
}

// Street rails run in asphalt with a narrow rubber flangeway on each side.
export function embedded(
  b: Batch,
  at: ReturnType<typeof frame>["at"],
  a: number,
  c: number,
  center: number,
) {
  for (const d of [center - gauge / 2, center + gauge / 2]) {
    b.quad(
      at(a, -0.123, d - 0.084),
      at(c, -0.123, d - 0.084),
      at(c, -0.123, d + 0.084),
      at(a, -0.123, d + 0.084),
      0x383837,
      finish.granulatedRubber,
    );
    rail(b, at, a, c, d, sunk);
  }
}

export function lightRail(spec: Alignment): Landmark {
  const { id, name, start, end, incline = 0, platforms = [], panel } = spec;
  const median = between(spec.median),
    curb = between(spec.curbs);
  const { point, along, across, length, band, breaks, crossing, crossings, road } = corridor({
    ...spec,
    median,
    dividedEdge: Math.max(...spec.curbs.flatMap((row) => row.slice(1))),
  });
  const cut = incline ? band(0, incline, -4.2, 4.2) : [];
  if (incline) road.cuts.push(cut);
  // Rubber panels carry people over the rails. Beyond the outermost walks the
  // tracks share the asphalt, as they do where the street running begins.
  const panels = crossings.map(([a, c]) => {
    const walks = spec.walks.filter(([u]) => u >= a && u <= c);
    const spread = (skew: number) => 2.2 + Math.abs(skew) * bed;
    return walks.length
      ? [
          Math.max(a, Math.min(...walks.map(([u, skew]) => u - spread(skew)))),
          Math.min(c, Math.max(...walks.map(([u, skew]) => u + spread(skew)))),
        ]
      : [a, c];
  });
  const paneled = (u: number) => panels.some(([a, c]) => u >= a && u <= c);
  const platform = (u: number, side: number) =>
    platforms.find((p) => p.side === side && u >= p.range[0] && u <= p.range[1]);
  const rampLength = 5;
  const height = ({ range: [lo, hi], ends }: Platform, u: number) =>
    -0.14 +
    0.39 *
      Math.max(
        0,
        Math.min(1, ends[0] ? (u - lo) / rampLength : 1, ends[1] ? (hi - u) / rampLength : 1),
      );
  // Distance up a ramp to where it clears the pavement beside it.
  const toe = 2.1;
  // The strip between the fence and the median curb is paved. Plant it
  // where the survey leaves room for a tree pit.
  for (const side of [-1, 1]) {
    const cuts = breaks(
      ...spec.median.map(([u]) => Math.max(0, Math.min(length, u))),
      ...platforms.flatMap(({ side: s, range: [lo, hi], ends }) =>
        s === side ? [lo, hi, ends[0] ? lo + toe : lo, ends[1] ? hi - toe : hi] : [],
      ),
    );
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1],
        b = cuts[i],
        mid = (a + b) / 2;
      if (b - a < 0.05 || crossing(mid)) continue;
      const stop = platform(mid, side),
        near = stop?.outer ?? bed;
      const [l, r] = [median(a, side), median(b, side)];
      if (Math.max(l, r) < near + 0.05) continue;
      const strip = (from: number): Polygon => [
        [
          point(a, side * from),
          point(b, side * from),
          point(b, side * Math.max(near, r)),
          point(a, side * Math.max(near, l)),
        ],
      ];
      const width = (l + r) / 2 - near;
      if (stop || width < 1.9) {
        // Tuck the back curb under the platform or fence. The foot of a ramp
        // is too low to hide it, so asphalt runs up to the ramp there.
        if (!stop || height(stop, mid) > 0) road.paved.push(strip(near - 0.4));
        continue;
      }
      road.lawns.push(strip(near));
      for (let u = Math.ceil(a / 10) * 10; u < b; u += 10) {
        if ([-3, 3].some((d) => u + d < 0 || u + d > length || crossing(u + d))) continue;
        const [x, z] = point(u, side * (near + width / 2));
        const lamp = u % 30 === 10;
        road.sites.push({
          x,
          z,
          kind: lamp ? "globe" : "tree",
          stripWidth: width,
          radius: lamp ? 0 : Math.min(2.4, width),
        });
      }
    }
  }
  const rise = (u: number) => (incline ? Math.min(0, 6.1 * (u / incline - 1)) : 0);
  return {
    id,
    name,
    anchor: point(length / 2, 0),
    viewDistance: Math.max(550, length + 180),
    // Paint only the two carriageways. The rail panels carry the same
    // pedestrian path across the reservation without zebra bars on steel.
    crosswalks: spec.walks.flatMap(([u, skew]) =>
      [-1, 1].map((side): [Point, Point] => {
        const at = (edge: typeof median) => {
          const d = edge(u + skew * side * edge(u, side), side);
          return point(u + skew * side * d, side * d);
        };
        return [at(median), at(curb)];
      }),
    ),
    road,
    transit: {
      color: spec.color,
      a: start,
      b: end,
      stop: spec.stop === undefined ? undefined : point(spec.stop, 0),
      cut,
      median: band(0, length, -bed, bed),
    },
    support(px, pz) {
      const u = along(px, pz),
        across_ = across(px, pz),
        d = Math.abs(across_);
      // Overlap the joints, where the outside of a bend would leave a gap.
      if (u < -0.3 || u > length + 0.3 || d > 9) return;
      // The overlap keeps the state of the section's own end. Otherwise a
      // crossing at the joint would close behind an invisible fence.
      if (crossing(Math.max(0, Math.min(length, u)))) return d < bed ? -0.14 : undefined;
      const stop = platform(Math.max(0, Math.min(length, u)), Math.sign(across_));
      if (stop && d >= inner) return d <= stop.outer ? height(stop, u) : undefined;
      if (d < bed) return null;
    },
    asset(b, { panes }) {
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

      function tie(u: number, side: number) {
        const first = b.courses.length;
        const index = Math.round(u / 0.67) * 5 + side + 1;
        const tint = [0x665244, 0x584a41, 0x706053, 0x51433a][index % 4];
        bar(u, u + 0.21, -0.113, -0.065, side * spacing, 2.66, tint, finish.timber);
        // Pick one of nine boards, avoiding the scan's seams. Grain runs
        // across the line, with a different longitudinal offset per tie.
        for (let k = first; k < b.courses.length; k += 3) {
          if (b.courses[k + 2] !== finish.timber) continue;
          const x = b.positions[k],
            z = -b.positions[k + 2];
          b.courses[k] = (2 * ((index % 9) + 0.08 + (0.84 * (along(x, z) - u)) / 0.21)) / 9;
          b.courses[k + 1] = across(x, z) + b.positions[k + 1] + ((index * 0.373) % 2);
        }
        // Thin exposed plates beneath the rail feet share the tie batch.
        for (const offset of [-gauge / 2, gauge / 2]) {
          const d = side * spacing + offset;
          b.quad(
            at(u + 0.014, -0.059, d + 0.155),
            at(u + 0.196, -0.059, d + 0.155),
            at(u + 0.196, -0.059, d - 0.155),
            at(u + 0.014, -0.059, d - 0.155),
            0x493830,
            finish.metal,
          );
        }
      }

      const joints = breaks(...platforms.flatMap((p) => p.range), ...panels.flat(), incline);
      const limits = joints.slice(0, 1);
      for (let j = 1; j < joints.length; j++) {
        const a = joints[j - 1],
          n = Math.ceil((joints[j] - a) / reach);
        for (let k = 1; k <= n; k++)
          limits.push(k === n ? joints[j] : a + ((joints[j] - a) * k) / n);
      }
      for (let j = 1; j < limits.length; j++) {
        const a = limits[j - 1],
          c = limits[j],
          mid = (a + c) / 2;
        const start = b.positions.length;
        if (!crossing(mid)) {
          box(a, c, -0.33, -0.112, -4.25, 4.25, 0xd0ceca, finish.ballast);
          // Align bed weathering to the ties before the portal grade is applied.
          for (let k = start; k < b.positions.length; k += 3) {
            const x = b.positions[k],
              z = -b.positions[k + 2];
            b.courses[k] = along(x, z);
            b.courses[k + 1] = across(x, z);
          }
          const end = crossing(c + 0.001) || c === length ? c - 0.21 : c;
          for (let u = Math.ceil(a / 0.67) * 0.67; u < end; u += 0.67)
            for (const side of [-1, 1]) tie(u, side);
        } else if (!paneled(mid)) {
          for (const side of [-1, 1]) embedded(b, at, a, c, side * spacing);
          continue;
        } else {
          for (const side of [-1, 1])
            for (const offset of [-1.13, 0, 1.13])
              bar(
                a,
                c,
                -0.145,
                -0.126,
                side * spacing + offset,
                offset === 0 ? 1.24 : 0.69,
                0x393d3c,
                finish.rubber,
              );
        }
        for (const side of [-1, 1])
          for (const offset of [-gauge / 2, gauge / 2])
            rail(b, at, a, c, side * spacing + offset, crossing(mid) ? sunk : 0);
        if (mid < incline) {
          for (let k = start; k < b.positions.length; k += 3)
            b.positions[k + 1] += rise(along(b.positions[k], -b.positions[k + 2]));
        }
        if (crossing(mid)) continue;
        for (const s of [-1, 1]) {
          if (platform(mid, s)) continue;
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
          railing(f, a, c, s * 4.25, base);
        }
      }
      for (const [u, skew] of spec.walks)
        for (const side of [-1, 1]) {
          const center = u + skew * side * 4.1;
          tactile(b, at, center - 1.55, center + 1.55, side * 4.1, -0.133, 0xf3b819);
        }
      if (incline) {
        box(-0.08, 0.02, -6.6, -0.34, -4.25, 4.25, 0x080a0c);
        box(-0.7, 0.32, -0.48, 0.65, -4.53, 4.53, concrete, finish.concrete);
        box(-0.62, 0.24, 0.65, 1.63, -4.44, 4.44, iron, finish.metal);
      }
      for (const stop of platforms) {
        const {
          side,
          outer,
          range: [lo, hi],
          ends,
          shelter: center,
        } = stop;
        const l = ends[0] ? lo + rampLength : lo,
          r = ends[1] ? hi - rampLength : hi;
        for (const [a, c] of [
          [lo, l],
          [l, r],
          [r, hi],
        ]) {
          if (c <= a) continue;
          const first = b.positions.length;
          bar(
            a,
            c,
            -0.3,
            0.25,
            (side * (inner + outer)) / 2,
            outer - inner,
            concrete,
            finish.concrete,
          );
          tactile(b, at, a, c, side * (inner + 0.04 + 0.3), 0.255, 0xf3b819);
          for (let k = first; k < b.positions.length; k += 3) {
            const u = along(b.positions[k], -b.positions[k + 2]);
            b.positions[k + 1] += height(stop, u) - 0.25;
          }
        }
        for (let u = l; u < r; u += 2.4) {
          bar(u, u + 0.065, 0.25, 1.36, side * (outer - 0.1), 0.08, iron, finish.metal);
          for (const y of [0.6, 1.3])
            bar(
              u,
              Math.min(r, u + 2.4),
              y,
              y + 0.055,
              side * (outer - 0.1),
              0.065,
              iron,
              finish.metal,
            );
        }
        if (ends[0]) roundel(b, f, lo + 14, side * (outer - 0.62));
        if (ends[1]) roundel(b, f, hi - 14, side * (outer - 0.62));
        if (center !== undefined && panel !== undefined)
          shelter(b, f, center, side, outer, panel, spec.canopy, panes);
      }
      // Contact and messenger pairs share an exact attachment at each mast.
      const joint = spec.previous
        ? frame(b, start, [2 * start[0] - spec.previous[0], 2 * start[1] - spec.previous[1]]).at
        : at;
      for (let u = 0; u < length;) {
        let v = Math.min(length, u + 28);
        for (const [a, c] of crossings) if (v >= a - 1 && v <= c + 1) v = Math.min(length, c + 2);
        const y = rise(u);
        const mast = u > 0 || (!incline && !crossing(0));
        if (mast) {
          bar(u - 0.12, u + 0.12, y - 0.16, y + 6.45, 0, 0.21, iron, finish.metal);
          box(u - 0.065, u + 0.065, y + 5.95, y + 6.09, -2.65, 2.65, iron, finish.metal);
        }
        for (const s of [-1, 1]) {
          const d = s * spacing;
          if (mast)
            b.quad(
              at(u, y + 6.43, 0),
              at(u, y + 6, d),
              at(u, y + 5.93, d),
              at(u, y + 6.36, 0),
              iron,
              finish.metal,
            );
          overhead(b, u === 0 ? joint : at, at, u, v, d, y, rise(v));
          if (mast)
            bar(
              u - 0.035,
              u + 0.035,
              y + contactHeight,
              y + messengerHeight,
              d,
              0.07,
              iron,
              finish.metal,
            );
        }
        u = v;
      }
    },
  };
}

type Face = ReturnType<typeof frame>;
export function roundel(b: Batch, { at, box }: Face, u: number, d: number, base = 0.25) {
  box(u - 0.065, u + 0.065, base, 3.46, d - 0.07, d + 0.07, iron, finish.metal);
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
function shelter(
  b: Batch,
  { at, box }: Face,
  u: number,
  s: number,
  outer: number,
  panel: number,
  paint: number,
  panes?: Batch,
) {
  // Fit the roof to the platform, leaving the tactile edge clear.
  const half = Math.min(1.31, (outer - inner) / 2 - 0.12),
    d = s * (outer - half - 0.1),
    rear = half - 0.22;
  for (let i = -6; i <= 6; i += 3) {
    box(
      u + i - 0.07,
      u + i + 0.07,
      0.25,
      3.18,
      d + s * rear - 0.07,
      d + s * rear + 0.07,
      paint,
      finish.metal,
    );
    box(
      u + i - 0.07,
      u + i + 0.07,
      2.97,
      3.12,
      d - half + 0.09,
      d + half - 0.09,
      paint,
      finish.metal,
    );
    if (i < 6 && panes) {
      const left = u + i,
        right = left + 3,
        back = d + s * rear;
      for (const [l, r] of [
        [left, right],
        [right, left],
      ])
        panes.quad(
          at(l, 0.56, back),
          at(r, 0.56, back),
          at(r, 2.83, back),
          at(l, 2.83, back),
          0xffffff,
        );
    }
  }
  for (let i = -6; i < 6; i++)
    box(u + i, u + i + 0.985, 3.12, 3.24, d - half + 0.02, d + half - 0.02, paint, finish.metal);
  box(u - 6.1, u + 6.1, 2.72, 3.18, d - half, d + half, paint, finish.metal);
  for (const side of [-1, 1]) {
    const p = (x: number, y: number) => at(u + x * side, y, d + side * (half + 0.01));
    b.quad(p(-2.7, 2.74), p(2.7, 2.74), p(2.7, 3.15), p(-2.7, 3.15), 0xffffff, 14);
    panelUV(b, panel);
  }
  for (const x of [u - 4.5, u - 1.5, u + 1.5, u + 4.5]) {
    box(
      x - 1.39,
      x + 1.39,
      1.36,
      1.42,
      d + s * rear - 0.045,
      d + s * rear + 0.045,
      paint,
      finish.metal,
    );
    box(x - 0.88, x + 0.88, 2.937, 2.978, d - 0.09, d + 0.09, 0xeae3c9, finish.lens);
  }
  // The timetable case clamps to the back rail, clear of the benches.
  const back = d + s * rear;
  box(u + 1.13, u + 1.97, 1.13, 2.34, back - 0.07, back + 0.07, iron, finish.metal);
  const x = u + 1.55;
  const p = (a: number, y: number) => at(x - s * a, y, back - s * 0.075);
  b.quad(p(-0.38, 1.18), p(0.38, 1.18), p(0.38, 2.29), p(-0.38, 2.29), 0xffffff, 14);
  timetable(b);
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
