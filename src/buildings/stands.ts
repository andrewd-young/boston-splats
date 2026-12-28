import type { Point } from "../generation/geography.ts";
import type { LandmarkPart } from "../generation/neighborhood.ts";
import { finish, type Batch } from "../render/geometry.ts";
import { Model, type Point3 } from "../render/model.ts";

// Raked seating between two lines, such as a field wall and the edge of a roof.
// Elevations are absolute, so rows stay level where the ground slopes.
export type Station = { front: Point; back: Point; low: number; high: number };
export type Tier = {
  spans: [Station, Station][];
  rowDepth: number;
  // Seat color by row, seat and section. Leave it out for a bare walkway.
  seat?: (row: number, seat: number, section: number) => number;
  // Stairs down through the stands, each placed in the nearest section.
  exits?: { at: Point; floor: (x: number, z: number) => number; reach: number }[];
};
// y is undefined where a seat back, rail or wall stands on that level.
export type Level = { base: number; y?: number };

const sectionWidth = 9,
  aisle = 0.55,
  seatWidth = 0.52,
  exitHalf = 1.3,
  tread = 0.3,
  landing = 0.4;
const concrete = 0x9a978f,
  shade = 0x7e7c76;

export const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const absolute = ([x, z]: Point, y: number): Point3 => [x, y, -z];

// Wind a quad so its front faces the given direction in render space.
export function facing(
  b: Batch,
  [p, q, r, s]: [Point3, Point3, Point3, Point3],
  toward: Point3,
  tint: number,
  kind: number = finish.concrete,
) {
  const u = q.map((v, i) => v - p[i]),
    v = s.map((w, i) => w - p[i]);
  const dot =
    (u[1] * v[2] - u[2] * v[1]) * toward[0] +
    (u[2] * v[0] - u[0] * v[2]) * toward[1] +
    (u[0] * v[1] - u[1] * v[0]) * toward[2];
  const width = Math.hypot(...u);
  if (dot >= 0) b.quad(p, q, r, s, tint, kind, 0, width);
  else b.quad(q, p, s, r, tint, kind, 0, width);
}

// Tip-up seat, folded, facing +Z. Only plain paint takes an instance color. The origin is the tread under its back.
function chair(distant: boolean) {
  const m = new Model(distant);
  if (distant) {
    m.block([0, 0.6, 0.06], [0.45, 0.46, 0.09], 0, 0xffffff, finish.paint);
    return m.build();
  }
  m.block([0, 0.66, 0.02], [0.45, 0.38, 0.03], 0, 0xffffff, finish.paint, [-0.1, 0, 0]);
  m.block([0, 0.56, 0.12], [0.43, 0.36, 0.04], 0, 0xe4e4e4, finish.paint, [-0.16, 0, 0]);
  m.block([0.255, 0.33, 0.07], [0.035, 0.66, 0.07], 0, 0x4b5450, finish.metal);
  m.block([0.255, 0.66, 0.16], [0.05, 0.03, 0.3], 0, 0xd0d0d0, finish.paint);
  return m.build();
}
const seat = Object.assign(() => chair(false), { distant: () => chair(true) });

type Exit = {
  origin: Point;
  out: Point;
  top: number;
  floor: number;
  reach: number;
  rise: number;
  steps: number;
};
type Section = {
  fl: Point;
  fr: Point;
  bl: Point;
  br: Point;
  low: [number, number];
  high: [number, number];
  rows: number;
  width: number;
  box: [number, number, number, number];
  cut: number;
  exit?: Exit;
};

export function stands({ spans, rowDepth, seat: color, exits = [] }: Tier) {
  const sections: Section[] = [];
  for (const [a, c] of spans) {
    const depth =
      (Math.hypot(a.back[0] - a.front[0], a.back[1] - a.front[1]) +
        Math.hypot(c.back[0] - c.front[0], c.back[1] - c.front[1])) /
      2;
    const p = mix(a.front, a.back, 0.5),
      q = mix(c.front, c.back, 0.5);
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / sectionWidth));
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = (i + 1) / n;
      const fl = mix(a.front, c.front, u),
        fr = mix(a.front, c.front, v),
        bl = mix(a.back, c.back, u),
        br = mix(a.back, c.back, v);
      const xs = [fl[0], fr[0], bl[0], br[0]],
        zs = [fl[1], fr[1], bl[1], br[1]];
      const l = mix(fl, bl, 0.5),
        r = mix(fr, br, 0.5);
      sections.push({
        fl,
        fr,
        bl,
        br,
        low: [lerp(a.low, c.low, u), lerp(a.low, c.low, v)],
        high: [lerp(a.high, c.high, u), lerp(a.high, c.high, v)],
        rows: Math.max(1, Math.round(depth / rowDepth)),
        width: Math.hypot(r[0] - l[0], r[1] - l[1]),
        box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
        cut: 0,
      });
    }
  }
  const point = (s: Section, u: number, t: number) =>
    mix(mix(s.fl, s.fr, u), mix(s.bl, s.br, u), t);
  const height = (s: Section, u: number, row: number) =>
    lerp(lerp(s.low[0], s.low[1], u), lerp(s.high[0], s.high[1], u), row / s.rows);
  for (const { at, floor, reach } of exits) {
    const away = (s: Section) => {
      const [x, z] = point(s, 0.5, 0);
      return Math.hypot(x - at[0], z - at[1]);
    };
    const s = sections.reduce((a, c) => (away(c) < away(a) ? c : a));
    const origin = point(s, 0.5, 0),
      end = point(s, 0.5, 1);
    const length = Math.hypot(end[0] - origin[0], end[1] - origin[1]);
    const out: Point = [(end[0] - origin[0]) / length, (end[1] - origin[1]) / length];
    const foot = floor(origin[0] + out[0] * reach, origin[1] + out[1] * reach);
    // The walkway in front lies one row below the first seats.
    const top = height(s, 0.5, 0) - (height(s, 0.5, s.rows) - height(s, 0.5, 0)) / s.rows;
    const steps = Math.ceil((top - foot) / 0.175);
    if (landing + steps * tread > reach) throw Error("Stairs too long for the stands");
    s.exit = { origin, out, top, floor: foot, reach, rise: (top - foot) / steps, steps };
    s.cut = Math.ceil(2.6 / rowDepth);
  }

  // Newton steps invert the slightly skewed patch of one section.
  function locate(s: Section, x: number, z: number) {
    const [l, b, r, t] = s.box;
    if (x < l || x > r || z < b || z > t) return;
    let u = 0.5,
      v = 0.5;
    for (let i = 0; i < 6; i++) {
      const p = mix(s.fl, s.bl, v),
        q = mix(s.fr, s.br, v),
        g = mix(s.fl, s.fr, u),
        h = mix(s.bl, s.br, u),
        [px, pz] = mix(p, q, u);
      const ax = q[0] - p[0],
        az = q[1] - p[1],
        cx = h[0] - g[0],
        cz = h[1] - g[1];
      const d = ax * cz - az * cx;
      if (Math.abs(d) < 1e-9) return;
      u += ((x - px) * cz - (z - pz) * cx) / d;
      v += (ax * (z - pz) - az * (x - px)) / d;
    }
    const e = 1e-6;
    if (u >= -e && u <= 1 + e && v >= -e && v <= 1 + e) return [u, v];
  }
  const span = (s: Section) => exitHalf / s.width;

  // Every floor at one point, since the stairs run beneath the rows.
  function levels(x: number, z: number) {
    const found: Level[] = [];
    for (const s of sections) {
      const e = s.exit;
      if (e) {
        const dx = x - e.origin[0],
          dz = z - e.origin[1];
        const d = dx * e.out[0] + dz * e.out[1],
          side = Math.abs(dx * e.out[1] - dz * e.out[0]);
        if (d >= 0 && d < e.reach + 0.3 && side < exitHalf) {
          const y = Math.max(e.floor, e.top - Math.ceil((d - landing) / tread) * e.rise);
          const base = Math.min(e.top, y);
          found.push({ base, y: side > exitHalf - 0.06 ? undefined : base });
        }
      }
      const place = locate(s, x, z);
      if (!place) continue;
      const [u, t] = place,
        along = Math.min(s.rows - 1e-6, Math.max(0, t * s.rows)),
        row = Math.floor(along);
      if (row < s.cut && Math.abs(u - 0.5) < span(s)) continue;
      const base = height(s, u, row);
      // Seats close the back of each row between the aisles.
      const seated = color && Math.min(u, 1 - u) * s.width > aisle && along - row > 0.93;
      const railed = row === s.cut && s.cut && Math.abs(u - 0.5) < span(s) && along - row < 0.1;
      found.push({ base, y: seated || railed ? undefined : base });
    }
    return found;
  }

  function draw(b: Batch) {
    const up: Point3 = [0, 1, 0];
    sections.forEach((s) => {
      const mid = point(s, 0.5, 0),
        end = point(s, 0.5, 1);
      const inward: Point3 = [mid[0] - end[0], 0, end[1] - mid[1]];
      const q = span(s);
      for (let row = 0; row < s.rows; row++) {
        const t = row / s.rows,
          next = (row + 1) / s.rows;
        const pieces = row < s.cut ? [0, 0.5 - q, 0.5 + q, 1] : [0, 1];
        for (let i = 0; i < pieces.length; i += 2) {
          const l = pieces[i],
            r = pieces[i + 1];
          const yl = height(s, l, row),
            yr = height(s, r, row);
          const drop = row ? height(s, 0, row) - height(s, 0, row - 1) : 0.6;
          const p = point(s, l, t),
            o = point(s, r, t);
          facing(
            b,
            [
              absolute(p, yl),
              absolute(o, yr),
              absolute(point(s, r, next), yr),
              absolute(point(s, l, next), yl),
            ],
            up,
            concrete,
          );
          facing(
            b,
            [absolute(p, yl - drop), absolute(o, yr - drop), absolute(o, yr), absolute(p, yl)],
            inward,
            shade,
          );
        }
      }
      if (s.exit) stairs(b, s, s.exit, inward);
    });
    // Close both ends of the rake.
    for (const [s, u, other] of [
      [sections[0], 0, 1],
      [sections[sections.length - 1], 1, 0],
    ] as const) {
      const p = point(s, u, 0.5),
        o = point(s, other, 0.5);
      for (let row = 0; row < s.rows; row++) {
        const a = point(s, u, row / s.rows),
          c = point(s, u, (row + 1) / s.rows),
          y = height(s, u, row);
        facing(
          b,
          [absolute(a, s.low[u] - 3), absolute(c, s.low[u] - 3), absolute(c, y), absolute(a, y)],
          [p[0] - o[0], 0, o[1] - p[1]],
          shade,
        );
      }
    }
  }

  function stairs(b: Batch, s: Section, e: Exit, inward: Point3) {
    const at = (d: number, side: number, y: number): Point3 => [
      e.origin[0] + e.out[0] * d + e.out[1] * side,
      y,
      -(e.origin[1] + e.out[1] * d - e.out[0] * side),
    ];
    const outward: Point3 = [-inward[0], 0, -inward[2]];
    const w = exitHalf;
    for (let k = 0; k <= e.steps; k++) {
      const y = e.top - k * e.rise,
        d = k ? landing + (k - 1) * tread : 0,
        far = k === e.steps ? e.reach + 0.3 : landing + k * tread;
      facing(b, [at(d, -w, y), at(d, w, y), at(far, w, y), at(far, -w, y)], [0, 1, 0], concrete);
      if (k)
        facing(
          b,
          [at(d, -w, y), at(d, w, y), at(d, w, y + e.rise), at(d, -w, y + e.rise)],
          outward,
          shade,
        );
      if (k)
        facing(
          b,
          [
            at(d, -w, y + e.rise + 0.004),
            at(d, w, y + e.rise + 0.004),
            at(d - 0.06, w, y + e.rise + 0.004),
            at(d - 0.06, -w, y + e.rise + 0.004),
          ],
          [0, 1, 0],
          0xd0a83a,
          finish.paint,
        );
    }
    // The ceiling follows the stairs from the last cut row down.
    const depth = Math.hypot(...inward),
      open = (s.cut * depth) / s.rows;
    const rake = (d: number) =>
      Math.max(e.floor + 2.7, e.top + 2.35 - (Math.max(0, d - landing) * e.rise) / tread);
    const knee = Math.min(e.reach, landing + ((e.top - e.floor - 0.35) * tread) / e.rise);
    const seats = (d: number) => height(s, 0.5, (d / depth) * s.rows);
    for (const side of [-w, w]) {
      const toward: Point3 = [-side * e.out[1], 0, -side * e.out[0]];
      facing(
        b,
        [
          at(0, side, e.top - 0.5),
          at(open, side, e.floor),
          at(open, side, seats(open)),
          at(0, side, seats(0)),
        ],
        toward,
        concrete,
      );
      facing(
        b,
        [
          at(open, side, e.floor),
          at(knee, side, e.floor),
          at(knee, side, rake(knee)),
          at(open, side, rake(open)),
        ],
        toward,
        0xc9c4b4,
      );
      facing(
        b,
        [
          at(knee, side, e.floor),
          at(e.reach, side, e.floor),
          at(e.reach, side, rake(e.reach)),
          at(knee, side, rake(knee)),
        ],
        toward,
        0xc9c4b4,
      );
      // Handrails.
      const lift = 0.92;
      facing(
        b,
        [
          at(landing, side * 0.94, e.top + lift),
          at(landing + e.steps * tread, side * 0.94, e.floor + lift),
          at(landing + e.steps * tread, side * 0.94, e.floor + lift + 0.05),
          at(landing, side * 0.94, e.top + lift + 0.05),
        ],
        toward,
        0x2b4c40,
        finish.metal,
      );
    }
    for (const [p, q] of [
      [open, knee],
      [knee, e.reach],
    ])
      facing(
        b,
        [at(p, -w, rake(p)), at(p, w, rake(p)), at(q, w, rake(q)), at(q, -w, rake(q))],
        [0, -1, 0],
        0xb9b5a8,
      );
    // Lintel and guard above the opening.
    facing(
      b,
      [
        at(open, -w, rake(open)),
        at(open, w, rake(open)),
        at(open, w, seats(open) + 0.75),
        at(open, -w, seats(open) + 0.75),
      ],
      inward,
      0x2b4c40,
      finish.metal,
    );
    facing(
      b,
      [
        at(open, -w, seats(open)),
        at(open, w, seats(open)),
        at(open, w, seats(open) + 0.75),
        at(open, -w, seats(open) + 0.75),
      ],
      outward,
      0x2b4c40,
      finish.metal,
    );
  }

  // Runs of seats between the aisles, shared by both levels of detail.
  function runs(s: Section, visit: (row: number, l: number, r: number) => void) {
    const edge = aisle / s.width,
      gap = span(s) + 0.1 / s.width;
    for (let row = 0; row < s.rows; row++)
      if (row < s.cut + 1 && s.cut) {
        visit(row, edge, 0.5 - gap);
        visit(row, 0.5 + gap, 1 - edge);
      } else visit(row, edge, 1 - edge);
  }
  function parts(): LandmarkPart[] {
    if (!color) return [];
    const cells = new Map<string, number[]>();
    sections.forEach((s, i) => {
      const [x, z] = point(s, 0.5, 0.5);
      const key = Math.floor(x / 26) + "," + Math.floor(z / 26);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push(i);
    });
    return [...cells.values()].map((ids) => {
      const xs = ids.flatMap((i) => [sections[i].box[0], sections[i].box[2]]),
        zs = ids.flatMap((i) => [sections[i].box[1], sections[i].box[3]]);
      const [l, r, f, k] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      return {
        anchor: [(l + r) / 2, (f + k) / 2],
        reach: Math.hypot(r - l, k - f) / 2,
        near(models) {
          for (const i of ids) {
            const s = sections[i];
            runs(s, (row, l, r) => {
              const t = (row + 0.86) / s.rows,
                a = point(s, l, t),
                c = point(s, r, t);
              const dx = c[0] - a[0],
                dz = c[1] - a[1],
                length = Math.hypot(dx, dz),
                n = Math.floor(length / seatWidth);
              if (n < 1) return;
              const mid = point(s, (l + r) / 2, 0);
              // Rotate the model's +Z toward the front of the tier.
              let nx = -dz / length,
                nz = dx / length;
              if ((mid[0] - a[0]) * nx + (mid[1] - a[1]) * nz < 0) [nx, nz] = [-nx, -nz];
              const yaw = Math.atan2(nx, -nz);
              for (let k = 0; k < n; k++) {
                const v = (k + 0.5) / n;
                models.place(
                  seat,
                  absolute(mix(a, c, v), height(s, lerp(l, r, v), row)),
                  yaw,
                  color(row, k, i),
                );
              }
            });
          }
        },
        far(b) {
          for (const i of ids) {
            const s = sections[i];
            const mid = point(s, 0.5, 0),
              end = point(s, 0.5, 1);
            const inward: Point3 = [mid[0] - end[0], 0, end[1] - mid[1]];
            runs(s, (row, l, r) => {
              const t = (row + 0.8) / s.rows,
                back = (row + 0.92) / s.rows;
              const yl = height(s, l, row),
                yr = height(s, r, row),
                tint = color(row, -1, i);
              const a = point(s, l, t),
                c = point(s, r, t);
              facing(
                b,
                [
                  absolute(a, yl + 0.36),
                  absolute(c, yr + 0.36),
                  absolute(c, yr + 0.83),
                  absolute(a, yl + 0.83),
                ],
                inward,
                tint,
                finish.paint,
              );
              facing(
                b,
                [
                  absolute(a, yl + 0.83),
                  absolute(c, yr + 0.83),
                  absolute(point(s, r, back), yr + 0.83),
                  absolute(point(s, l, back), yl + 0.83),
                ],
                [0, 1, 0],
                tint,
                finish.paint,
              );
            });
          }
        },
      };
    });
  }
  // Openings where stairs meet the concourse behind the stands.
  const doors = sections.flatMap(({ exit: e }) =>
    e
      ? [
          {
            at: [e.origin[0] + e.out[0] * e.reach, e.origin[1] + e.out[1] * e.reach] as Point,
            half: exitHalf,
          },
        ]
      : [],
  );
  return { levels, draw, parts, doors };
}
