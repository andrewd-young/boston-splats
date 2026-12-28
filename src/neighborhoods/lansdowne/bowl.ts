import { grade, inside, type Lot, type Point } from "../../generation/geography.ts";
import { absolute, facing, mix, stands, type Station } from "../../buildings/stands.ts";
import { finish, frame, type Batch } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

// The playing field is level. Street grades around it differ by more than a metre.
export const level = 2.55;
export const home: Point = [-240.7, -1768.65];
export const monster = { height: 11.33, board: [13, 42] as [number, number] };
export const bullpens = {
  left: [-264.5, -1654] as Point,
  right: [-221.4, -1654] as Point,
  depth: 6.1,
};
const pole: Point = [-329, -1737.7],
  corner: Point = [-304.7, -1671.3],
  triangle: Point = [-272.4, -1644.3];

// Surveyed bowl from the left field corner, around home, to right field. Each
// line runs from the field wall to the edge of the roof, then the back wall.
type Line = { wall: Point; roof: Point; rear?: Point };
const lines: Line[] = [
  { wall: [-327.6, -1738.3], roof: [-330.6, -1746] },
  { wall: [-320.6, -1741], roof: [-322, -1743.9], rear: [-334, -1751.6] },
  { wall: [-310, -1745.1], roof: [-317.4, -1749.7], rear: [-330.2, -1757.7] },
  { wall: [-295.5, -1750.7], roof: [-310.9, -1760.3], rear: [-323.6, -1768.2] },
  { wall: [-286.9, -1766.4], roof: [-300.7, -1776.7], rear: [-313, -1785.6] },
  { wall: [-286.2, -1768.4], roof: [-293.3, -1784.3], rear: [-301.8, -1797] },
  { wall: [-266.2, -1777.2], roof: [-272.5, -1793.2], rear: [-278.6, -1808] },
  { wall: [-255, -1779.9], roof: [-260.9, -1799.2], rear: [-265.4, -1814.2] },
  { wall: [-246.7, -1783.9], roof: [-248.7, -1802.5], rear: [-250.4, -1818] },
  { wall: [-237, -1783.4], roof: [-231, -1801.2], rear: [-228, -1817.5] },
  { wall: [-230.4, -1779.9], roof: [-219.1, -1795.6], rear: [-210.4, -1808.6] },
  { wall: [-226, -1774.8], roof: [-209.2, -1783.4], rear: [-196, -1791.6] },
  { wall: [-222.8, -1764], roof: [-204.5, -1772.9], rear: [-190.2, -1777.6] },
  { wall: [-219.4, -1753.7], roof: [-199.6, -1752.8], rear: [-184.6, -1755.6] },
  { wall: [-214.2, -1737.4], roof: [-195.5, -1736.3], rear: [-180.7, -1738] },
  { wall: [-216.1, -1724.5], roof: [-193.8, -1724.5], rear: [-179, -1724.5] },
  { wall: [-216.3, -1699.9], roof: [-193.8, -1700], rear: [-179, -1700] },
  { wall: [-210.9, -1682.5], roof: [-193.8, -1682.5], rear: [-179, -1682.5] },
  { wall: [-211.2, -1662], roof: [-193.8, -1656], rear: [-179, -1656] },
  { wall: [-214.9, -1656], roof: [-202.8, -1648] },
  { wall: [-221.4, -1654], roof: [-221.4, -1637.2] },
];
// Lines at either end of each dugout, and the aisles that open to the field.
const dugoutLines = [
  [5, 6],
  [11, 13],
];
export const openings: Point[] = [lines[6].wall, lines[11].wall, lines[17].wall];
const dugoutDepth = 2.8,
  frontRow = 0.45,
  rake = 0.2,
  crossing = 1.8;

const span = (a: Point, c: Point) => Math.hypot(c[0] - a[0], c[1] - a[1]);
const along = (a: Point, c: Point, d: number) => mix(a, c, d / span(a, c));
const sunk = (i: number) => dugoutLines.some(([p, q]) => i >= p && i < q);
const height = ({ wall, roof }: Line, d = span(wall, roof)) => level + frontRow + rake * d;
export const dugouts: Point[][] = lines.slice(0, -1).flatMap((l, i) => {
  if (!sunk(i)) return [];
  const m = lines[i + 1];
  // Front edge first, in the direction of the field ring.
  return [[l.wall, m.wall, along(m.wall, m.roof, dugoutDepth), along(l.wall, l.roof, dugoutDepth)]];
});

export type Run = { a: Point; c: Point; top: number; kind?: "monster" | "center" | "dugout" };
// Counterclockwise from above, starting at the left field wall.
export const wall: Run[] = [
  { a: corner, c: pole, top: monster.height, kind: "monster" },
  { a: pole, c: lines[0].wall, top: 1.1 },
  ...lines.slice(0, -1).map((l, i): Run => {
    const c = lines[i + 1].wall;
    if (sunk(i)) return { a: l.wall, c, top: 0, kind: "dugout" };
    return { a: l.wall, c, top: i < 17 ? 0.95 : 1.4 };
  }),
  { a: bullpens.right, c: bullpens.left, top: 1.6 },
  { a: bullpens.left, c: [-264.5, -1647.4], top: 5.2 },
  { a: [-264.5, -1647.4], c: triangle, top: 5.2 },
  { a: triangle, c: corner, top: 5.2, kind: "center" },
];
export const fieldRing = wall.map((r) => r.a);

const red = 0x9c2a2e,
  blue = 0x2d4f7c,
  seatGreen = 0x2f6b4f;
// Weathering keeps neighbouring seats from matching exactly.
const worn = (tint: number, row: number, k: number) => {
  if (k < 0) return tint;
  const n = 0.88 + 0.2 * (((row * 37 + k * 61) % 17) / 17);
  return [16, 8, 0].reduce((c, s) => c | (Math.min(255, ((tint >> s) & 255) * n) << s), 0);
};
const pairs = (items: Station[]): [Station, Station][] =>
  items.slice(0, -1).map((a, i) => [a, items[i + 1]]);

const boxes = stands({
  spans: lines.slice(0, -1).map((l, i): [Station, Station] => {
    const d = sunk(i) ? dugoutDepth : 0;
    const station = (m: Line): Station => ({
      front: along(m.wall, m.roof, d),
      back: m.roof,
      low: height(m, d),
      high: height(m),
    });
    return [station(l), station(lines[i + 1])];
  }),
  rowDepth: 0.84,
  seat: (row, k) => worn(red, row, k),
});
const covered = lines.filter((l): l is Required<Line> => !!l.rear);
const aisleBack = (l: Required<Line>) => along(l.roof, l.rear, crossing);
const walkway = stands({
  spans: pairs(
    covered.map((l) => ({ front: l.roof, back: aisleBack(l), low: height(l), high: height(l) })),
  ),
  rowDepth: 100,
});
const street = (x: number, z: number) => grade(x, z) + 0.06;
const hallReach = 10.2;
const middle = (i: number) => mix(aisleBack(covered[i]), aisleBack(covered[i + 1]), 0.5);
const grandstand = stands({
  spans: pairs(
    covered.map((l) => {
      const front = aisleBack(l),
        low = height(l) + 0.31;
      return { front, back: l.rear, low, high: low + 0.37 * span(front, l.rear) };
    }),
  ),
  rowDepth: 0.84,
  seat: (row, k) => worn(blue, row, k),
  exits: [4, 6, 8, 11, 13, 15].map((i) => ({ at: middle(i), floor: street, reach: hallReach })),
});
// Bleachers rise behind the pens and the center field wall to Lansdowne Street.
const bench = (front: Point, back: Point): Station => {
  const low = level + 2.1;
  return { front, back, low, high: low + rake * span(front, back) };
};
const bleachers = stands({
  spans: pairs([
    bench([-221.4, -1646.2], [-221.4, -1608]),
    bench([-264.5, -1646.6], [-262, -1608]),
    bench([-272.6, -1643.6], [-281.8, -1608.8]),
    bench([-287, -1656.4], [-295.6, -1643.2]),
    bench([-303.4, -1669.6], [-307, -1664.6]),
  ]),
  rowDepth: 0.84,
  // One red seat marks the longest home run hit here, in row 37.
  seat: (row, k, section) =>
    row === 36 && k === 7 && section === 2 ? 0xc8242a : worn(seatGreen, row, k),
});
const perch = (p: Point, out: Point): Station => ({
  front: p,
  back: out,
  low: level + 10.35,
  high: level + 11.75,
});
const monsterSeats = stands({
  spans: [[perch(pole, [-335, -1735.5]), perch(corner, [-310.6, -1665.2])]],
  rowDepth: 1.5,
  seat: (row, k) => worn(seatGreen, row, k),
});
const tiers = [boxes, walkway, grandstand, bleachers];
export const seating = [boxes, grandstand, bleachers, monsterSeats];

// Concourse behind and beneath the grandstand, open to the street gates.
type Bay = { inner: Point; outer: Point };
const outers: Point[] = [
  [-311.5, -1816],
  [-294, -1826.2],
  [-271.7, -1826.2],
  [-251.5, -1826.1],
  [-226, -1825.9],
  [-203, -1825.6],
  [-176, -1812],
  [-176, -1781],
  [-176, -1756],
  [-176, -1738.5],
  [-176, -1724.5],
  [-176, -1700],
  [-176, -1682.5],
  [-176, -1656],
];
const bays: Bay[] = covered.slice(4).map((l, i) => ({
  inner: along(aisleBack(l), l.rear, hallReach),
  outer: outers[i],
}));
// The corner at Van Ness Street needs a vertex of its own.
bays.splice(6, 0, { inner: mix(bays[5].inner, bays[6].inner, 0.5), outer: [-176, -1825.5] });
const headroom = 4.5;
const cells = bays.slice(0, -1).map((a, i) => {
  const c = bays[i + 1];
  return { a, c, ring: [a.inner, c.inner, c.outer, a.outer] };
});
const doors = grandstand.doors;
type Gate = { at: Point; half: number };
export const streetGates: Gate[] = [
  { at: [-271.7, -1827.2], half: 1.8 },
  { at: [-177.6, -1826.4], half: 0.98 },
];
const counters = cells.flatMap(({ a, c }) => {
  const n = span(a.inner, c.inner);
  const door = doors.find((d) => segment(a.inner, c.inner, d.at) < 1);
  const u = door ? span(a.inner, door.at) : 0;
  // The longer clear stretch beside a stair holds the stand.
  const [l, r] = !door ? [0.6, n - 0.6] : u > n - u ? [0.6, u - 1.9] : [u + 1.9, n - 0.6];
  if (r - l < 4) return [];
  const width = Math.min(7, r - l),
    s = (l + r - width) / 2;
  const [p, q] = [mix(a.inner, c.inner, s / n), mix(a.inner, c.inner, (s + width) / n)];
  const room = mix(a.outer, c.outer, 0.5);
  return [{ p, q, room }];
});
const posts = bays.map(({ inner, outer }) => mix(inner, outer, 0.5));

export function segment(a: Point, c: Point, [x, z]: Point) {
  const dx = c[0] - a[0],
    dz = c[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
}

// Height above grade where the walker can stand, or null where solid.
export function floor(
  x: number,
  z: number,
  previous: number | undefined,
  mound: (x: number, z: number) => number,
) {
  const ground = grade(x, z);
  for (const { at, half } of streetGates)
    if (Math.abs(x - at[0]) < half - 0.06 && z < at[1] + 2.2 && z > at[1] - 0.6) return 0.06;
  const open = openings.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.6);
  if (!open && wall.some((r) => segment(r.a, r.c, [x, z]) < 0.14)) return null;
  if (dugouts.some((d) => inside(x, z, d))) return null;
  const found = tiers.flatMap((t) => t.levels(x, z));
  if (inside(x, z, fieldRing)) {
    const y = level + mound(x, z);
    found.push({ base: y, y });
  }
  for (const { a, c, ring } of cells) {
    if (!inside(x, z, ring)) continue;
    const door = doors.some((d) => Math.hypot(d.at[0] - x, d.at[1] - z) < 1.24);
    const solid =
      (!door && segment(a.inner, c.inner, [x, z]) < 0.14) ||
      segment(a.outer, c.outer, [x, z]) < 0.14 ||
      posts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.24) ||
      counters.some(({ p, q }) => segment(p, q, [x, z]) < 1.45);
    const base = street(x, z);
    found.push({ base, y: solid ? undefined : base });
  }
  if (!found.length) return null;
  if (previous === undefined) {
    const top = found.reduce((a, c) => (c.base > a.base ? c : a));
    return top.y === undefined ? null : top.y - ground;
  }
  const near = found.filter((f) => Math.abs(f.base - ground - previous) < 0.55);
  if (!near.length || near.some((f) => f.y === undefined)) return null;
  const nearest = near.reduce((a, c) =>
    Math.abs(c.base - ground - previous) < Math.abs(a.base - ground - previous) ? c : a,
  );
  return nearest.y! - ground;
}

const green = 0x24513f,
  dark = 0x17362b,
  roofing = 0x6fa79c,
  steel = 0x2c5243,
  cream = 0xcfc9b8;
const up: [number, number, number] = [0, 1, 0],
  down: [number, number, number] = [0, -1, 0];
const toward = (a: Point, c: Point) => absolute([c[0] - a[0], c[1] - a[1]], 0);

export function bowl(b: Batch, lots: readonly Lot[], panels: number) {
  for (const s of [...tiers, monsterSeats]) s.draw(b);
  roofs(b, lots);
  hall(b, panels);
  // Rear wall of the grandstand and its columns.
  covered.slice(0, -1).forEach((l, i) => {
    const m = covered[i + 1];
    const low = Math.min(...[l, m].map((q) => street(...q.rear))) + headroom;
    facing(
      b,
      [absolute(l.rear, low), absolute(m.rear, low), absolute(m.rear, 16), absolute(l.rear, 16)],
      toward(l.rear, l.roof),
      0x2a5a47,
      finish.metal,
    );
    const n = Math.max(1, Math.round(span(l.roof, m.roof) / 6.5));
    for (let k = 0; k < n; k++) {
      const p = mix(aisleBack(l), aisleBack(m), (k + 0.02) / n),
        q = mix(l.rear, m.rear, (k + 0.02) / n);
      const y = height(l) + ((height(m) - height(l)) * k) / n;
      column(b, along(p, q, 0.3), y, 16);
      column(b, along(p, q, 7.2), y + 2.6, 16);
    }
  });
}
function column(b: Batch, [x, z]: Point, low: number, high: number) {
  const f = frame(b, [x - 0.11, z], [x + 0.11, z], false, 0);
  f.box(0, 0.22, low, high, -0.11, 0.11, steel, finish.metal);
  f.box(-0.12, 0.34, high - 0.5, high, -0.23, 0.23, steel, finish.metal);
}

// Surveyed roof masses, raised clear of the seats they cover.
function roofs(b: Batch, lots: readonly Lot[]) {
  const over = lots.filter((l) => l.top > 11 && l.top < 11.9),
    solid = lots.filter((l) => l.top > 15 && l.top < 16),
    high = lots.filter((l) => l.top > 16.5);
  const covers = (x: number, z: number) =>
    [...over, ...solid, ...high].some((l) => inside(x, z, l.ring));
  const bowlSide = (x: number, z: number) =>
    inside(x, z, fieldRing) || boxes.levels(x, z).length > 0;
  for (const lot of [...over, ...solid, ...high]) {
    const top = lot.top + 2.4,
      base = lot.top < 12 ? top - 0.5 : lot.top < 16 ? level - 1 : lot.top < 18 ? 15 : 16;
    // Keep the masses inside the street wall.
    const ring = lot.ring.map(([x, z]): Point => [Math.min(x, -176.6), Math.max(z, -1825.4)]);
    b.cap(
      [ring],
      top,
      lot.top > 26 ? 0x9b9e9b : lot.top > 16 ? roofing : 0x7f7d73,
      finish.metal,
      0,
    );
    const start = b.indices.length;
    b.cap([ring], base, cream, finish.metal, 0);
    for (let i = start; i < b.indices.length; i += 3)
      [b.indices[i + 1], b.indices[i + 2]] = [b.indices[i + 2], b.indices[i + 1]];
    ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length],
        d = span(a, c);
      if (d < 0.6) return;
      const f = frame(b, a, c, false, 0);
      const [x, , w] = f.at(d / 2, 0, 0.8);
      const field = bowlSide(x, -w);
      const inner = !field && covers(x, -w);
      const low = field || inner || base < 5 ? base : 9;
      f.face(0, d, low, top, 0, green, finish.metal);
      if (inner) return;
      f.box(-0.2, d + 0.2, top - 0.35, top + 0.08, -0.2, field ? 0.5 : 0.9, roofing, finish.metal);
      if (d < 2 || lot.top < 12) return;
      if (field) {
        // Clubs and the press box look over the field through long windows.
        f.box(0, d, base, base + 0.9, 0, 0.3, 0x1f5a41, finish.metal);
        for (let y = base + 1.2; y + 2 < top; y += 3.4) {
          f.face(0.2, d - 0.2, y, y + 1.9, 0.03, 0x2b3a3c, finish.glass);
          f.box(0, d, y - 0.12, y, 0, 0.12, 0xc9cdc0, finish.metal);
          const n = Math.max(1, Math.round(d / 2.2));
          for (let k = 0; k <= n; k++)
            f.face((k * (d - 0.08)) / n, (k * (d - 0.08)) / n + 0.08, y, y + 1.9, 0.05, 0xc9cdc0);
        }
        return;
      }
      for (let y = Math.max(low, base) + 0.6; y < top - 1.4; y += 2.9)
        f.face(0.2, d - 0.2, y, y + 1.5, 0.03, dark, finish.metal);
      const n = Math.max(1, Math.round(d / 6));
      for (let k = 0; k <= n; k++) {
        const u = Math.min(d - 0.3, (k * d) / n);
        f.box(u, u + 0.3, low, top, 0, 0.26, 0x3b4a45, finish.metal);
      }
    });
  }
}

function hall(b: Batch, panels: number) {
  cells.forEach(({ a, c }) => {
    const nu = Math.max(1, Math.round(span(a.outer, c.outer) / 3.5)),
      nv = Math.max(2, Math.round(span(a.inner, a.outer) / 3.5));
    const at = (u: number, v: number) => mix(mix(a.inner, c.inner, u), mix(a.outer, c.outer, u), v);
    const floorAt = (u: number, v: number) => {
      const p = at(u, v);
      return absolute(p, street(...p));
    };
    const ceilingAt = (u: number, v: number) => {
      const p = at(u, v);
      return absolute(p, street(...p) + headroom);
    };
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const [l, r, f, k] = [i / nu, (i + 1) / nu, j / nv, (j + 1) / nv];
        facing(b, [floorAt(l, f), floorAt(r, f), floorAt(r, k), floorAt(l, k)], up, 0x8f8b82);
        facing(
          b,
          [ceilingAt(l, f), ceilingAt(r, f), ceilingAt(r, k), ceilingAt(l, k)],
          down,
          0xb4b0a2,
        );
      }
    // Steel beams and strip lights cross the ceiling.
    for (let i = 0; i < nu; i++) {
      const p = at((i + 0.5) / nu, 0.02),
        q = at((i + 0.5) / nu, 0.98);
      const y = street(...mix(p, q, 0.5)) + headroom;
      const f = frame(b, p, q, false, 0);
      f.box(0, f.length, y - 0.42, y + 0.2, -0.09, 0.09, steel, finish.metal);
      for (const v of [0.22, 0.72])
        f.box(
          f.length * v - 0.7,
          f.length * v + 0.7,
          y - 0.52,
          y - 0.44,
          -0.07,
          0.07,
          0xfff3d8,
          finish.display,
        );
    }
    lining(b, a.inner, c.inner, a.outer, true);
    lining(b, a.outer, c.outer, a.inner, false);
  });
  for (const [end, next] of [
    [bays[0], bays[1]],
    [bays[bays.length - 1], bays[bays.length - 2]],
  ])
    lining(b, end.inner, end.outer, mix(next.inner, next.outer, 0.5), true);
  for (const p of posts) {
    const y = street(...p);
    column(b, p, y, y + headroom);
    const f = frame(b, [p[0] - 0.2, p[1]], [p[0] + 0.2, p[1]], false, 0);
    f.box(0, 0.4, y, y + 0.5, -0.2, 0.2, 0xd0a83a, finish.metal);
  }
  counters.forEach((stand, i) => concession(b, stand, panels + (i % 3)));
}
// Painted block wall, open at the stairs or the street gates.
function lining(b: Batch, a: Point, c: Point, room: Point, inner: boolean) {
  const n = span(a, c);
  const f = frame(b, a, c, false, 0);
  const at = (u: number, y: number) => {
    const [x, , z] = f.at(u, 0, 0);
    return absolute([x, -z], street(x, -z) + y);
  };
  const panel = (l: number, r: number, low: number, high: number, tint: number) =>
    facing(
      b,
      [at(l, low), at(r, low), at(r, high), at(l, high)],
      toward(a, room),
      tint,
      finish.concrete,
    );
  const gaps = (inner ? doors : streetGates)
    .filter((g) => segment(a, c, g.at) < 1.6)
    .map((g) => ({
      u: ((g.at[0] - a[0]) * (c[0] - a[0]) + (g.at[1] - a[1]) * (c[1] - a[1])) / n,
      half: g.half,
    }))
    .sort((p, q) => p.u - q.u);
  let end = 0;
  for (const g of [...gaps, { u: Infinity, half: 0 }]) {
    const stop = Math.min(n, g.u - g.half);
    if (stop > end) {
      panel(end, stop, 0, 1.3, 0x2b5b48);
      panel(end, stop, 1.3, headroom, cream);
    }
    if (g.half)
      panel(Math.max(0, g.u - g.half), Math.min(n, g.u + g.half), 2.68, headroom, 0x2b5b48);
    end = Math.max(end, g.u + g.half);
  }
}
function concession(b: Batch, { p, q, room }: (typeof counters)[number], panel: number) {
  let f = frame(b, p, q, false, 0);
  const [x, , z] = f.at(0, 0, 1);
  if ((x - p[0]) * (room[0] - p[0]) + (-z - p[1]) * (room[1] - p[1]) < 0)
    f = frame(b, q, p, false, 0);
  const y = street(...mix(p, q, 0.5)),
    n = f.length;
  f.box(0, n, y, y + 1.08, 0.1, 1.2, green, finish.paintedWood);
  f.box(-0.05, n + 0.05, y + 1.08, y + 1.14, 0.05, 1.3, 0xb9beb5, finish.metal);
  f.face(0, n, y + 1.14, y + 2.7, 0.06, 0x3a3630);
  f.box(0, n, y + 2.7, y + 3.7, 0, 1.1, dark, finish.metal);
  for (const u of [0, n - 0.12]) f.box(u, u + 0.12, y, y + 2.7, 0, 1.1, green, finish.paintedWood);
  const half = Math.min(2.6, n / 2 - 0.2);
  f.face(n / 2 - half, n / 2 + half, y + 2.86, y + 3.54, 1.12, 0xffffff, 14);
  panelUV(b, panel);
  for (let u = 0.5; u < n - 0.8; u += 1.5) {
    f.face(u, u + 1.2, y + 1.95, y + 2.6, 0.08, 0xffe2ae, finish.display);
    f.box(u + 0.2, u + 0.7, y + 1.14, y + 1.5, 0.25, 0.7, 0xaeb2ab, finish.metal);
  }
}

// Center field board. The mapped point fixes its place, and its size is estimated.
export function videoBoard(b: Batch) {
  const f = frame(b, [-292, -1626], [-266.5, -1610.5], false, 0),
    y = level + 14;
  f.box(0, f.length, y, y + 10.5, -0.9, 0.9, dark, finish.metal);
  for (let u = 1; u < f.length; u += 4)
    f.box(u, u + 0.28, level + 4, y + 0.4, -0.3, 0.3, 0x3b4a45, finish.metal);
  for (const s of [-0.95, 0.95])
    f.box(
      0,
      f.length,
      y + 10.1,
      y + 10.5,
      Math.min(s, s * 1.1),
      Math.max(s, s * 1.1),
      0x3b4a45,
      finish.metal,
    );
  return { f, y };
}
