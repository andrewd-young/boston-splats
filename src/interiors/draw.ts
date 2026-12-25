import { fillAround, finish, frame, type Batch } from "../render/geometry.ts";
import { ceilingLamps } from "./lamps.ts";
import {
  doorHead,
  openingsAlong,
  partitionThickness,
  slabThickness,
  type Plan,
  type RoomKind,
  type Spot,
} from "./plan.ts";

const plaster = 0xe6dfd0,
  trim = 0xf0ebdf,
  ceiling = 0xeeebe3,
  board = 0x9a6b43,
  rail = 0x5e3e2a;
const tiled: Partial<Record<RoomKind, number>> = { bath: 0xc9cdc8, kitchen: 0xb9b2a2 };

export function drawInterior(batch: Batch, plan: Plan) {
  const { shell, envelope, levels, stair } = plan;
  const { point, storey, floors, datum } = shell;
  const { well, gap, turn, steps, tread, rise } = stair;
  const wall = (a: Spot, b: Spot) => frame(batch, point(a), point(b), false, datum);
  const corners = ({ left, right, front, back }: typeof well): Spot[] => [
    [left, front],
    [right, front],
    [right, back],
    [left, back],
  ];
  // The well touches the entry wall, so it notches the outline. A hole that
  // shares an edge with its outline does not triangulate.
  const outer = envelope.map(point),
    notched = [
      ...outer,
      ...corners({ ...well, left: envelope[0][0] })
        .reverse()
        .map(point),
    ];
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * storey,
      top = y + storey - slabThickness;
    const { rooms, partitions } = levels[floor];
    batch.cap([floor ? notched : outer], y, board, finish.wood, datum);
    batch.cap([floor < floors - 1 ? notched : outer], top, ceiling, finish.plain, datum);
    for (const { kind, left, right, front, back } of rooms) {
      const color = tiled[kind];
      if (color !== undefined)
        batch.cap(
          [corners({ left, right, front, back }).map(point)],
          y + 0.004,
          color,
          finish.plain,
          datum,
        );
    }
    envelope.forEach((a, i) => {
      const b = envelope[(i + 1) % envelope.length];
      const f = wall(a, b);
      const holes = openingsAlong(shell, a, b);
      // The well needs an unbroken wall past each floor slab.
      fillAround(f.length, y - (floor ? slabThickness : 0), top, holes, (h) =>
        f.face(h.left, h.right, h.low, h.high, 0, plaster),
      );
      for (const h of holes) {
        if (h.low < y || h.low > top) continue;
        // Line the reveal between the siding and the plaster.
        const out = shell.local(...h.a),
          across = Math.abs((out[0] - a[0]) * (b[1] - a[1]) - (out[1] - a[1]) * (b[0] - a[0]));
        const deep = across / f.length;
        const probe = f.at(0, 0, 1);
        const away = shell.local(probe[0], -probe[2]);
        const [nx, ny] = [away[0] - a[0], away[1] - a[1]];
        const outward = nx * (b[1] - a[1]) - ny * (b[0] - a[0]) > 0 ? 1 : -1;
        const [near, far] = outward > 0 ? [0, deep] : [-deep, 0];
        f.box(h.left - 0.03, h.left, h.low, h.high, near, far, trim, finish.paintedWood);
        f.box(h.right, h.right + 0.03, h.low, h.high, near, far, trim, finish.paintedWood);
        f.box(h.left, h.right, h.high, h.high + 0.03, near, far, trim, finish.paintedWood);
        if (!h.door)
          f.box(h.left, h.right, h.low - 0.03, h.low, near, far, trim, finish.paintedWood);
        const lip = outward > 0 ? [-0.03, 0] : [0, 0.03];
        for (const u of [h.left - 0.05, h.right + 0.05])
          f.box(u - 0.05, u + 0.05, h.low, h.high + 0.1, lip[0], lip[1], trim, finish.paintedWood);
        f.box(h.left, h.right, h.high, h.high + 0.1, lip[0], lip[1], trim, finish.paintedWood);
        if (!h.door)
          f.box(
            h.left - 0.12,
            h.right + 0.12,
            h.low - 0.05,
            h.low,
            lip[0] * 2.4,
            lip[1] * 2.4,
            trim,
            finish.paintedWood,
          );
      }
    });
    for (const { a, b, doors } of partitions) {
      const f = wall(a, b),
        half = partitionThickness / 2;
      const holes = doors.map(({ at, width }) => ({
        left: at - width / 2,
        right: at + width / 2,
        low: y,
        high: y + doorHead,
      }));
      fillAround(f.length, y, top, holes, ({ left, right, low, high }) =>
        f.box(left, right, low, high, -half, half, plaster),
      );
      for (const { left, right, high } of holes) {
        for (const u of [left, right])
          f.box(u - 0.05, u + 0.05, y, high, -half - 0.02, half + 0.02, trim, finish.paintedWood);
        f.box(
          left - 0.05,
          right + 0.05,
          high,
          high + 0.1,
          -half - 0.02,
          half + 0.02,
          trim,
          finish.paintedWood,
        );
      }
      fillAround(
        f.length,
        y,
        y + 0.14,
        holes.map((h) => ({ ...h, left: h.left - 0.05, right: h.right + 0.05 })),
        ({ left, right, low, high }) =>
          f.box(left, right, low, high, -half - 0.015, half + 0.015, trim, finish.paintedWood),
      );
    }
  }
  const half = steps / 2,
    mid = (gap[0] + gap[1]) / 2;
  // Keep both sides of a flight in one frame that runs toward the back.
  const run = wall([0, well.front], [0, well.back]);
  const sign = shell.local(...(([x, , z]) => [x, -z] as const)(run.at(0, 0, 1)))[0] > 0 ? 1 : -1;
  function slab(
    l: number,
    r: number,
    low: number,
    high: number,
    s: number,
    S: number,
    color = board,
    surface: number = finish.wood,
  ) {
    const [p, q] = sign > 0 ? [s, S] : [-S, -s];
    run.box(l, r, low, high, p, q, color, surface);
  }
  const end = turn - well.front,
    length = well.back - well.front,
    painted = finish.paintedWood,
    // Depth of the plaster below the lowest corner of each step.
    under = 0.09;
  function incline(s: number, S: number, from: number, to: number, color: number) {
    batch.quad(
      run.at(0, from, s * sign),
      run.at(end, to, s * sign),
      run.at(end, to, S * sign),
      run.at(0, from, S * sign),
      color,
    );
  }
  function stringer(
    s: number,
    low: number,
    lowEnd: number,
    high: number,
    highEnd: number,
    color = trim,
  ) {
    batch.quad(
      run.at(0, low, s * sign),
      run.at(end, lowEnd, s * sign),
      run.at(end, highEnd, s * sign),
      run.at(0, high, s * sign),
      color,
    );
  }
  for (let floor = 0; floor < floors - 1; floor++) {
    const base = floor * storey;
    for (let i = 0; i < half - 1; i++) {
      const y = base + (i + 1) * rise;
      slab(i * tread, (i + 1) * tread + 0.02, y - rise - 0.06, y, well.left, gap[0]);
      const Y = base + (steps - 1 - i) * rise;
      slab(i * tread - 0.02, (i + 1) * tread, Y - rise - 0.06, Y, gap[1], well.right);
    }
    const y = base + half * rise;
    slab(end, length, y - 0.24, y, well.left, well.right);
    // A beam carries the landing and takes the ends of both sloped ceilings.
    slab(end, end + 0.08, y - 2 * rise - under, y - rise, well.left, well.right, trim, painted);
    // Plaster closes the underside of each flight. A stringer hides the step ends.
    for (const [s, S, from, to] of [
      [well.left, gap[0], base - rise - under, y - 2 * rise - under],
      [gap[1], well.right, base + storey - 2 * rise - under, y - rise - under],
    ]) {
      incline(s, S, from, to, ceiling);
      const edge = S === gap[0] ? S + 0.01 : s - 0.01;
      stringer(edge, from, to, from + 2 * rise + 0.13, to + 2 * rise + 0.13);
    }
    for (let i = 0; i < half; i++) {
      const u = Math.min(i * tread + 0.12, end - 0.03);
      const low = base + Math.min(i + 1, half) * rise,
        high = base + (steps - 1 - Math.min(i, half - 1)) * rise;
      slab(u - 0.015, u + 0.015, low, low + 0.98, mid - 0.045, mid - 0.015, trim, painted);
      slab(u - 0.015, u + 0.015, high, high + 0.8, mid + 0.015, mid + 0.045, trim, painted);
    }
    for (const [side, from, to] of [
      [-0.03, base + rise, base + half * rise],
      [0.03, base + storey - rise, base + half * rise],
    ]) {
      const s = mid + side;
      for (const h of [0.87, 0.94]) incline(s - 0.03, s + 0.03, from + h, to + h, rail);
      for (const d of [-0.03, 0.03])
        stringer(s + d, from + 0.87, to + 0.87, from + 0.94, to + 0.94, rail);
    }
  }
  // Newel posts receive the rails at every turn.
  const post = (u: number, low: number, high: number) =>
    slab(u - 0.05, u + 0.05, low, high, gap[0] + 0.01, gap[1] - 0.01, trim, painted);
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * storey;
    post(0, y - (floor ? 2 * rise : 0), y + 1.22);
    if (floor < floors - 1) post(end, y + (half - 2) * rise, y + half * rise + 1.05);
  }
  // Close the space below the lowest return flight and guard the top landing.
  slab(-0.03, 0.03, 0, storey - 2 * rise, gap[0], well.right, plaster, finish.plain);
  stringer(gap[1], 0, 0, storey - 2 * rise, half * rise);
  // A band around the well covers the edge of every floor between two storeys.
  for (let floor = 1; floor < floors; floor++) {
    const y = floor * storey,
      low = y - slabThickness - 0.02;
    slab(-0.06, 0.02, y - 2 * rise - under, y - rise, well.left, well.right, trim, painted);
    slab(-0.06, 0.02, y - rise, y - 0.002, well.left, well.right);
    slab(length - 0.02, length + 0.02, low, y + 0.14, well.left, well.right, trim, painted);
    slab(0, length, low, y + 0.14, well.left - 0.02, well.left + 0.02, trim, painted);
    slab(0, length, low, y + 0.14, well.right - 0.02, well.right + 0.02, trim, painted);
  }
  const top = (floors - 1) * storey;
  for (let s = well.left + 0.08; s < gap[0]; s += 0.13)
    slab(-0.015, 0.015, top, top + 0.9, s - 0.015, s + 0.015, trim, painted);
  slab(-0.035, 0.035, top + 0.88, top + 0.95, well.left, gap[0] + 0.02);
  for (const { spot, y, lit } of ceilingLamps(plan)) {
    // A shallow opal bowl on a brass ring.
    const ring = (radius: number, height: number) =>
      Array.from({ length: 13 }, (_, i) => {
        const angle = (i * Math.PI) / 6;
        const [x, z] = point([
          spot[0] + radius * Math.cos(angle),
          spot[1] + radius * Math.sin(angle),
        ]);
        return [x, datum + y + height, -z] as const;
      });
    const profile = [
      ring(0.17, 0.07),
      ring(0.17, 0.045),
      ring(0.155, 0.04),
      ring(0.13, -0.02),
      ring(0.07, -0.05),
      ring(0.001, -0.06),
    ];
    for (let j = 1; j < profile.length; j++)
      for (let i = 0; i < 12; i++) {
        const [a, b] = [profile[j - 1], profile[j]];
        const glow = j > 2;
        batch.quad(
          [...a[i]],
          [...a[i + 1]],
          [...b[i + 1]],
          [...b[i]],
          glow ? (lit ? 0xffd9a0 : 0xe9e4d8) : 0xa8894f,
          glow && lit ? finish.illuminated : finish.plain,
        );
      }
  }
}
