import { tactile } from "./tactile.ts";
import type { Point } from "../generation/geography.ts";
import type { Landmark } from "../generation/neighborhood.ts";
import { corridor, railing, type Corridor } from "./corridor.ts";
import { finish, frame, type Batch } from "../render/geometry.ts";
import { panelUV, timetable } from "../render/signs.ts";

type Alignment = Corridor & {
  id: string;
  name: string;
  // Distances along the median in metres. Crossings are flush with asphalt.
  // Station at the track centre, then metres along per metre across.
  walks: [station: number, skew: number][];
  verge: [number, number];
  dividedEdge: number;
  incline: number;
  platform: [number, number];
  canopy: number;
  panel: number;
  color: string;
};
const iron = 0x303735,
  concrete = 0xa6a096;
export const gauge = 1.435,
  spacing = 1.96;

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

export function lightRail(spec: Alignment): Landmark {
  const {
    id,
    name,
    start,
    end,
    incline,
    crossings,
    platform: [lo, hi],
    panel,
  } = spec;
  const { point, along, across, length, band, breaks, crossing, road, plant } = corridor(spec);
  const cut = incline ? band(0, incline, -4.2, 4.2) : [];
  if (incline) road.cuts.push(cut);
  const cuts = breaks(lo, hi);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i];
    if (!crossing((a + b) / 2) && (b <= lo || a >= hi)) plant(a, b);
  }
  const rise = (u: number) => (incline ? Math.min(0, 6.1 * (u / incline - 1)) : 0);
  const inner = 3.55,
    outer = 7.15,
    rampLength = 5;
  const platform = (u: number) => u >= lo && u <= hi;
  const height = (u: number) =>
    -0.14 + 0.39 * Math.min(1, (u - lo) / rampLength, (hi - u) / rampLength);
  const stop = point((lo + hi) / 2, 0);
  return {
    id,
    name,
    anchor: point(length / 2, 0),
    viewDistance: Math.max(550, length + 180),
    // Paint only the two carriageways. The rail panels carry the same
    // pedestrian path across the reservation without zebra bars on steel.
    crosswalks: spec.walks.flatMap(([u, skew]) =>
      [-1, 1].map((side): [Point, Point] => {
        const at = (d: number) => point(u + skew * side * d, side * d);
        return [at(spec.verge[1]), at(spec.dividedEdge)];
      }),
    ),
    road,
    transit: {
      color: spec.color,
      a: start,
      b: end,
      stop,
      cut,
      median: band(0, length, -6.9, 6.9),
    },
    support(px, pz) {
      const u = along(px, pz),
        d = Math.abs(across(px, pz));
      if (u < 0 || u > length || d > 7.2) return;
      if (crossing(u)) return -0.14;
      if (platform(u) && d >= inner && d <= outer) return height(u);
      if (d < 4.5) return null;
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

      const limits = breaks(lo, hi, incline);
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
        } else {
          for (const side of [-1, 1])
            for (const offset of [-1.13, 0, 1.13])
              bar(
                a,
                c,
                -0.145,
                -0.131,
                side * spacing + offset,
                offset === 0 ? 1.24 : 0.69,
                0x393d3c,
                finish.rubber,
              );
        }
        for (const side of [-1, 1])
          for (const offset of [-gauge / 2, gauge / 2])
            rail(b, at, a, c, side * spacing + offset, crossing(mid) ? 0.157 : 0);
        if (mid < incline) {
          for (let k = start; k < b.positions.length; k += 3)
            b.positions[k + 1] += rise(along(b.positions[k], -b.positions[k + 2]));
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
      for (const side of [-1, 1]) {
        for (const [a, c] of [
          [lo, lo + rampLength],
          [lo + rampLength, hi - rampLength],
          [hi - rampLength, hi],
        ]) {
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
            b.positions[k + 1] += height(u) - 0.25;
          }
        }
        for (let u = lo + rampLength; u < hi - rampLength; u += 2.4) {
          bar(u, u + 0.065, 0.25, 1.36, side * (outer - 0.1), 0.08, iron, finish.metal);
          for (const y of [0.6, 1.3])
            bar(
              u,
              Math.min(hi - rampLength, u + 2.4),
              y,
              y + 0.055,
              side * (outer - 0.1),
              0.065,
              iron,
              finish.metal,
            );
        }
        for (const u of [lo + 14, hi - 14]) roundel(b, f, u, side * 6.53);
        shelter(b, f, (lo + hi) / 2 + side * 14, side, panel, spec.canopy, panes);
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
          if (u > 0)
            b.quad(
              at(u, y + 6.43, 0),
              at(u, y + 6, d),
              at(u, y + 5.93, d),
              at(u, y + 6.36, 0),
              iron,
              finish.metal,
            );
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
  panel: number,
  paint: number,
  panes?: Batch,
) {
  const d = s * 5.65;
  for (let i = -6; i <= 6; i += 3) {
    box(
      u + i - 0.07,
      u + i + 0.07,
      0.25,
      3.18,
      d + s * 1.09 - 0.07,
      d + s * 1.09 + 0.07,
      paint,
      finish.metal,
    );
    box(u + i - 0.07, u + i + 0.07, 2.97, 3.12, d - 1.22, d + 1.22, paint, finish.metal);
    if (i < 6 && panes) {
      const left = u + i,
        right = left + 3,
        back = d + s * 1.09;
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
    box(u + i, u + i + 0.985, 3.12, 3.24, d - 1.29, d + 1.29, paint, finish.metal);
  box(u - 6.1, u + 6.1, 2.72, 3.18, d - 1.31, d + 1.31, paint, finish.metal);
  for (const side of [-1, 1]) {
    const p = (x: number, y: number) => at(u + x * side, y, d + side * 1.32);
    b.quad(p(-2.7, 2.74), p(2.7, 2.74), p(2.7, 3.15), p(-2.7, 3.15), 0xffffff, 14);
    panelUV(b, panel);
  }
  for (const x of [u - 4.5, u - 1.5, u + 1.5, u + 4.5]) {
    box(
      x - 1.39,
      x + 1.39,
      1.36,
      1.42,
      d + s * 1.09 - 0.045,
      d + s * 1.09 + 0.045,
      paint,
      finish.metal,
    );
    box(x - 0.88, x + 0.88, 2.937, 2.978, d - 0.09, d + 0.09, 0xeae3c9, finish.lens);
  }
  // The timetable case clamps to the back rail, clear of the benches.
  const back = d + s * 1.09;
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
