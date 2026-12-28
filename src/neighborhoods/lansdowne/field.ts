import { finish, frame, type Batch } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";
import type { Point } from "../../generation/geography.ts";
import { absolute, facing, mix } from "../../buildings/stands.ts";
import {
  bullpens,
  dugouts,
  fieldRing,
  home,
  level,
  monster,
  openings,
  segment,
  wall,
  type Run,
} from "./bowl.ts";

// Mapped surfaces. Each ring lies wholly inside the one that contains it.
const lawn: Point[] = [
  [-244.8, -1777.5],
  [-280.6, -1761.2],
  [-289.6, -1746.2],
  [-321.8, -1734.9],
  [-302.1, -1680.5],
  [-278.3, -1661.0],
  [-221.9, -1660.0],
  [-216.8, -1665.5],
  [-217.0, -1682.5],
  [-222.8, -1703.4],
  [-222.9, -1738.5],
  [-230.8, -1771.8],
  [-232.4, -1774.2],
  [-234.5, -1776.5],
  [-236.6, -1777.7],
  [-239.2, -1778.2],
  [-241.9, -1778.0],
];
const clay: Point[] = [
  [-238.0, -1763.9],
  [-231.8, -1745.9],
  [-230.5, -1745.5],
  [-229.4, -1745.0],
  [-228.8, -1744.2],
  [-228.1, -1743.0],
  [-227.6, -1741.2],
  [-227.2, -1738.8],
  [-227.1, -1736.0],
  [-227.4, -1734.4],
  [-225.8, -1729.7],
  [-226.9, -1729.2],
  [-228.0, -1731.8],
  [-229.4, -1730.2],
  [-230.8, -1729.2],
  [-232.6, -1727.8],
  [-235.5, -1726.0],
  [-238.0, -1724.9],
  [-240.8, -1723.9],
  [-243.8, -1723.0],
  [-247.5, -1722.8],
  [-249.9, -1722.9],
  [-252.8, -1723.0],
  [-255.8, -1723.5],
  [-258.6, -1724.5],
  [-261.1, -1725.5],
  [-263.9, -1727.0],
  [-266.6, -1728.9],
  [-269.1, -1731.0],
  [-271.3, -1733.2],
  [-273.1, -1736.0],
  [-274.1, -1738.0],
  [-275.4, -1740.9],
  [-276.4, -1744.0],
  [-276.9, -1745.7],
  [-277.3, -1748.7],
  [-277.6, -1751.5],
  [-277.4, -1754.2],
  [-277.3, -1755.0],
  [-280.1, -1754.2],
  [-280.6, -1755.5],
  [-275.3, -1757.2],
  [-274.1, -1758.9],
  [-272.8, -1760.0],
  [-270.1, -1761.5],
  [-268.1, -1762.4],
  [-265.3, -1762.2],
  [-263.8, -1761.5],
  [-245.8, -1767.5],
  [-245.9, -1768.8],
  [-245.6, -1770.0],
  [-244.9, -1771.2],
  [-243.5, -1772.5],
  [-242.1, -1773.2],
  [-240.5, -1773.4],
  [-239.3, -1773.2],
  [-237.9, -1772.5],
  [-236.8, -1771.5],
  [-236.0, -1770.5],
  [-235.5, -1769.0],
];
const infield: Point[] = [
  [-245.5, -1766.0],
  [-263.2, -1759.8],
  [-262.8, -1758.2],
  [-262.8, -1756.9],
  [-263.4, -1756.0],
  [-264.2, -1755.2],
  [-264.6, -1754.8],
  [-258.2, -1736.7],
  [-257.4, -1736.7],
  [-256.4, -1736.5],
  [-255.8, -1736.2],
  [-255.0, -1735.7],
  [-254.5, -1734.9],
  [-236.0, -1741.2],
  [-236.0, -1742.0],
  [-236.0, -1742.8],
  [-235.8, -1743.7],
  [-235.1, -1744.5],
  [-234.0, -1745.2],
  [-233.3, -1745.4],
  [-239.5, -1763.2],
  [-240.6, -1763.0],
  [-241.9, -1763.0],
  [-243.0, -1763.4],
  [-244.0, -1764.0],
  [-244.9, -1765.0],
];
const mound: Point[] = [
  [-245.6, -1751.5],
  [-245.8, -1752.5],
  [-246.1, -1753.5],
  [-246.8, -1754.2],
  [-247.8, -1754.5],
  [-248.8, -1754.5],
  [-249.8, -1754.4],
  [-250.5, -1753.8],
  [-251.0, -1753.0],
  [-251.3, -1752.2],
  [-251.3, -1751.2],
  [-251.0, -1750.5],
  [-250.5, -1749.8],
  [-249.8, -1749.2],
  [-249.0, -1748.9],
  [-248.1, -1748.9],
  [-247.1, -1749.2],
  [-246.3, -1749.8],
  [-245.8, -1750.5],
];
const deckL: Point[] = [
  [-248.0, -1769.5],
  [-248.1, -1770.2],
  [-248.4, -1770.8],
  [-248.9, -1771.2],
  [-249.5, -1771.5],
  [-250.1, -1771.5],
  [-250.8, -1771.4],
  [-251.3, -1771.0],
  [-251.6, -1770.5],
  [-251.8, -1769.9],
  [-251.8, -1769.2],
  [-251.6, -1768.7],
  [-251.2, -1768.2],
  [-250.8, -1767.8],
  [-250.1, -1767.7],
  [-249.4, -1767.7],
  [-248.8, -1768.0],
  [-248.4, -1768.4],
  [-248.1, -1769.0],
];
const deckR: Point[] = [
  [-231.8, -1762.0],
  [-231.9, -1762.5],
  [-232.3, -1763.2],
  [-232.8, -1763.5],
  [-233.3, -1763.9],
  [-234.0, -1763.9],
  [-234.6, -1763.7],
  [-235.1, -1763.4],
  [-235.5, -1762.8],
  [-235.8, -1762.2],
  [-235.8, -1761.5],
  [-235.5, -1761.0],
  [-235.1, -1760.5],
  [-234.5, -1760.2],
  [-233.9, -1760.0],
  [-233.3, -1760.0],
  [-232.8, -1760.2],
  [-232.2, -1760.8],
  [-231.9, -1761.2],
];
const coachR: Point[] = [
  [-229.0, -1749.0],
  [-227.0, -1743.2],
  [-225.8, -1743.5],
  [-227.9, -1749.5],
];
const coachL: Point[] = [
  [-269.4, -1764.4],
  [-269.1, -1763.2],
  [-263.1, -1765.0],
  [-263.6, -1766.4],
];
const green = 0x1f5a41,
  pad = 0x1c5039,
  steel = 0x3b4a45,
  chalk = 0xeeece4,
  yellow = 0xe8c21c;
// Unit vectors down the third and first base lines, from the mapped grass edges.
const third: Point = [-0.942, 0.335],
  first: Point = [0.335, 0.942];
const base = 27.43,
  rubber = 18.44,
  moundTop = 0.254;
const second: Point = [third[0] + first[0], third[1] + first[1]];
const plate: Point = [
  home[0] + (second[0] / Math.SQRT2) * rubber,
  home[1] + (second[1] / Math.SQRT2) * rubber,
];
export function moundLevel(x: number, z: number) {
  const r = Math.hypot(x - plate[0], z - plate[1]);
  return moundTop * Math.max(0, Math.min(1, (2.75 - r) / 1.9));
}

// skin.glsl tells the ballpark from other pitches by these offsets in U.
const grass = 1000,
  dirt = 3000;
// One flat sheet in the field's own axes, so mowing follows the base lines.
function sheet(b: Batch, rings: Point[][], clay: boolean) {
  const start = b.courses.length;
  b.cap(rings, level, 0xffffff, finish.soccer, 0);
  for (let i = start; i < b.courses.length; i += 3) {
    const x = b.courses[i] - home[0],
      z = b.courses[i + 1] - home[1];
    b.courses[i] = (clay ? dirt : grass) + x * third[0] + z * third[1];
    b.courses[i + 1] = 1000 + x * first[0] + z * first[1];
  }
}
function local(u: number, v: number): Point {
  return [home[0] + third[0] * u + first[0] * v, home[1] + third[1] * u + first[1] * v];
}
function patch(b: Batch, points: [number, number][], y: number, tint: number) {
  const [p, q, r, s] = points.map(([u, v]) => absolute(local(u, v), y));
  facing(b, [p, q, r, s], [0, 1, 0], tint, finish.paint);
}

export function field(b: Batch, panels: number) {
  sheet(b, [fieldRing, lawn], true);
  sheet(b, [lawn, clay, deckL, deckR, coachL, coachR], false);
  for (const r of [deckL, deckR, coachL, coachR]) sheet(b, [r], true);
  sheet(b, [clay, infield], true);
  sheet(b, [infield, mound], false);
  diamond(b);
  for (const run of wall) fence(b, run, panels);
  distances(b, panels + 4);
  for (const d of dugouts) dugout(b, d);
  pens(b);
  poles(b);
}

function diamond(b: Batch) {
  // The mound rises as a low cone around a flat top.
  const n = 28,
    at = (i: number, r: number) => {
      const w = (i * 2 * Math.PI) / n;
      const p: Point = [plate[0] + r * Math.cos(w), plate[1] + r * Math.sin(w)];
      return absolute(p, level + moundLevel(...p) + 0.004);
    };
  const start = b.courses.length;
  for (let i = 0; i < n; i++)
    for (const [r, s] of [
      [0, 0.85],
      [0.85, 2.75],
    ])
      facing(
        b,
        [at(i, r), at(i + 1, r), at(i + 1, s), at(i, s)],
        [0, 1, 0],
        0xffffff,
        finish.soccer,
      );
  for (let i = start; i < b.courses.length; i += 3) {
    b.courses[i] = dirt + b.positions[i] - plate[0];
    b.courses[i + 1] = 1000 - b.positions[i + 2] - plate[1];
  }
  const y = level + 0.018;
  // Under the mound's lip the mapped ring is still clay.
  sheet(b, [mound], true);
  const [pu, pv] = [rubber / Math.SQRT2, rubber / Math.SQRT2];
  const c = Math.SQRT1_2;
  const turned = (x: number, z: number): [number, number] => [pu + (x - z) * c, pv + (x + z) * c];
  patch(
    b,
    [turned(-0.08, -0.3), turned(0.08, -0.3), turned(0.08, 0.3), turned(-0.08, 0.3)],
    level + moundTop + 0.02,
    chalk,
  );
  // Home plate points down both foul lines.
  patch(
    b,
    [
      [0, 0],
      [0.305, 0],
      [0.43, 0.215],
      [0.215, 0.43],
    ],
    y,
    chalk,
  );
  patch(
    b,
    [
      [0, 0],
      [0.215, 0.43],
      [0, 0.305],
      [0, 0.1],
    ],
    y,
    chalk,
  );
  for (const [u, v] of [
    [base - 0.38, 0],
    [0, base - 0.38],
    [base - 0.19, base - 0.19],
  ]) {
    const [p, q, r, s] = [
      [u, v],
      [u + 0.38, v],
      [u + 0.38, v + 0.38],
      [u, v + 0.38],
    ].map(([a, d]) => local(a, d));
    const f = frame(b, p, q, false, 0);
    const back = Math.hypot(s[0] - p[0], s[1] - p[1]) * (Math.sign(facingSide(p, q, r)) || 1);
    f.box(0, 0.38, level, level + 0.08, Math.min(0, back), Math.max(0, back), chalk, finish.paint);
  }
  // Chalk runs to the walls. Boxes stand either side of the plate.
  const line = (p: [number, number], q: [number, number], w = 0.05) => {
    const dx = q[0] - p[0],
      dz = q[1] - p[1],
      d = Math.hypot(dx, dz) || 1,
      nx = (-dz / d) * w,
      nz = (dx / d) * w;
    patch(
      b,
      [
        [p[0] - nx, p[1] - nz],
        [q[0] - nx, q[1] - nz],
        [q[0] + nx, q[1] + nz],
        [p[0] + nx, p[1] + nz],
      ],
      y,
      chalk,
    );
  };
  line([0.5, 0], [93.6, 0]);
  line([0, 0.5], [0, 91.3]);
  line([base / 2, -0.91], [base, -0.91]);
  const box = (x: number, z: number): [number, number] => [0.21 + (x - z) * c, 0.21 + (x + z) * c];
  for (const s of [-1, 1]) {
    const [l, r] = [s * 0.37, s * 1.59];
    const corners = [box(-0.92, l), box(0.92, l), box(0.92, r), box(-0.92, r)];
    corners.forEach((p, i) => line(p, corners[(i + 1) % 4]));
  }
  line(box(-0.92, -0.55), box(-2.6, -0.55));
  line(box(-0.92, 0.55), box(-2.6, 0.55));
}
const facingSide = (p: Point, q: Point, r: Point) =>
  (r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0]);

function fence(b: Batch, { a, c, top, kind }: Run, panels: number) {
  if (kind === "monster") return face(b, a, c, panels);
  if (kind === "dugout") return;
  const length = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const f = frame(b, a, c, false, 0);
  // The ring runs counterclockwise from above, so its inside is the back.
  const gates = openings
    .map(([x, z]) => {
      const u = ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / length;
      const [p, q] = mix(a, c, u / length);
      return Math.hypot(p - x, q - z) < 0.3 ? u : NaN;
    })
    .filter((u) => u > -0.7 && u < length + 0.7)
    .sort((p, q) => p - q);
  let end = 0;
  for (const u of [...gates, Infinity]) {
    const stop = Math.min(length, u - 0.62);
    if (stop > end + 0.02) {
      f.box(end, stop, level - 0.9, level + top, 0, 0.22, pad, finish.canvas);
      f.box(end, stop, level + top, level + top + 0.05, -0.02, 0.24, green, finish.metal);
    }
    end = Math.max(end, u + 0.62);
  }
}

// The playing face of the left field wall.
function face(b: Batch, a: Point, c: Point, panels: number) {
  const f = frame(b, c, a, false, 0),
    top = level + monster.height,
    n = f.length;
  f.box(0, n, level - 0.6, top, -0.3, 0, green, finish.metal);
  for (let u = 1.22; u < n; u += 1.22)
    f.face(u - 0.012, u + 0.012, level + 2.4, top, 0.004, 0x194b36);
  for (let y = 4.9; y < monster.height; y += 2.44)
    f.face(0, n, level + y, level + y + 0.024, 0.004, 0x194b36);
  f.box(0, n, level, level + 2.35, 0, 0.12, pad, finish.canvas);
  f.box(0, n, top, top + 0.08, -0.35, 0.05, 0xb9beb5, finish.metal);
  f.face(0, n, top - 0.12, top - 0.02, 0.012, 0xb3282d);
  // Hand-operated board, 13 m from the pole. Its size is estimated.
  const l = monster.board[0],
    r = monster.board[1];
  f.box(l, r, level + 0.5, level + 4.5, 0.12, 0.2, 0x17422f, finish.metal);
  for (const y of [0.5, 4.42]) f.face(l, r, level + y, level + y + 0.08, 0.215, 0xd9d8cc);
  for (const u of [l, r - 0.08, l + 8.6])
    f.face(u, u + 0.08, level + 0.5, level + 4.5, 0.215, 0xd9d8cc);
  const text = (u: number, v: number, y: number, h: number, panel: number, d = 0.21) => {
    f.face(u, v, level + y, level + y + h, d, 0xffffff, 14);
    panelUV(b, panel);
  };
  text(l + 9, r - 0.3, 3.35, 0.8, panels);
  text(l + 9, r - 0.3, 2.2, 1.0, panels + 1);
  text(l + 9, r - 0.3, 1.05, 1.0, panels + 2);
  text(l + 0.6, l + 8.2, 3.35, 0.8, panels + 3);
  // Balls, strikes and outs.
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < (i ? 2 : 3); k++)
      f.box(
        l + 1.1 + i * 2.5 + k * 0.62,
        l + 1.5 + i * 2.5 + k * 0.62,
        level + 2.2,
        level + 2.6,
        0.2,
        0.25,
        k < 1 ? (i ? 0xe0462f : 0x5fd07a) : 0x2a3b33,
        finish.lens,
      );
  // Ladder from 4 m up to the top.
  const u = r + 3.2;
  for (const s of [-0.24, 0.24])
    f.box(u + s - 0.03, u + s + 0.03, level + 4, top, 0.1, 0.16, 0xc9cdc6, finish.metal);
  for (let y = 4.2; y < monster.height; y += 0.32)
    f.box(u - 0.24, u + 0.24, level + y, level + y + 0.035, 0.11, 0.15, 0xc9cdc6, finish.metal);
}

function distances(b: Batch, panel: number) {
  // Mapped wall points with the club's posted distances.
  const left = wall[0],
    center = wall[wall.length - 1];
  const marks: [Point, number][] = [
    [mix(left.c, left.a, 0.05), 0],
    [mix(left.c, left.a, 0.93), 1],
    [mix(center.c, center.a, 0.45), 2],
    [mix(center.c, center.a, 0.93), 3],
    [mix(bullpens.right, bullpens.left, 0.04), 4],
    [[-211.2, -1680.4], 5],
  ];
  for (const [p, i] of marks) {
    const run = wall.reduce((x, y) => (segment(y.a, y.c, p) < segment(x.a, x.c, p) ? y : x));
    const f = frame(b, run.c, run.a, false, 0);
    const u =
      ((p[0] - run.c[0]) * (run.a[0] - run.c[0]) + (p[1] - run.c[1]) * (run.a[1] - run.c[1])) /
      f.length;
    const tall = run.top > 4,
      h = tall ? 1.15 : 0.62,
      w = tall ? 1.2 : 0.65,
      y = tall ? 2.7 : 0.2;
    f.face(u - w, u + w, level + y, level + y + h, 0.02, 0xffffff, 14);
    panelUV(b, panel + i);
  }
}

// Sunken bench under a low roof that carries the front row.
function dugout(b: Batch, [a, c, d, e]: Point[]) {
  const floor = level - 0.85,
    roof = level + 1.02;
  const inward = absolute([(a[0] + c[0] - d[0] - e[0]) / 2, (a[1] + c[1] - d[1] - e[1]) / 2], 0);
  const back: [number, number, number] = [-inward[0], 0, -inward[2]];
  facing(
    b,
    [absolute(a, floor), absolute(c, floor), absolute(d, floor), absolute(e, floor)],
    [0, 1, 0],
    0x6c6a63,
  );
  facing(
    b,
    [absolute(e, floor), absolute(d, floor), absolute(d, roof), absolute(e, roof)],
    inward,
    0x245843,
    finish.paintedWood,
  );
  facing(
    b,
    [absolute(a, floor), absolute(c, floor), absolute(c, level), absolute(a, level)],
    back,
    0x77756d,
  );
  for (const [p, q, o] of [
    [a, e, c],
    [c, d, a],
  ])
    facing(
      b,
      [absolute(p, floor), absolute(q, floor), absolute(q, roof), absolute(p, roof)],
      absolute([o[0] - p[0], o[1] - p[1]], 0),
      0x245843,
      finish.paintedWood,
    );
  const f = frame(b, c, a, false, 0);
  const n = f.length,
    s = Math.sign(facingSide(c, a, d)) || 1,
    deep = Math.hypot(d[0] - c[0], d[1] - c[1]);
  const slab = (
    l: number,
    r: number,
    low: number,
    high: number,
    p: number,
    q: number,
    tint: number,
    kind: number,
  ) => f.box(l, r, low, high, Math.min(s * p, s * q), Math.max(s * p, s * q), tint, kind);
  slab(0, n, roof, roof + 0.14, -0.12, deep, green, finish.paint);
  slab(0.5, n - 0.5, floor + 0.42, floor + 0.48, deep - 0.75, deep - 0.3, 0x8a5a36, finish.wood);
  slab(0.5, n - 0.5, floor + 0.6, floor + 0.95, deep - 0.3, deep - 0.25, 0x8a5a36, finish.wood);
  for (let u = 0.1; u < n; u += (n - 0.2) / 9)
    slab(u - 0.05, u + 0.05, floor, roof, 0.05, 0.15, 0xd6d3c4, finish.metal);
  slab(0, n, level + 0.42, level + 0.47, 0.08, 0.12, 0xd6d3c4, finish.metal);
}

// Two mapped pens side by side, with a mound and a plate at opposite ends.
function pens(b: Batch) {
  const { left, right, depth } = bullpens;
  const [x0, z0] = left,
    x1 = right[0];
  const middle = -243.45,
    top = level + 0.004;
  for (const [l, r] of [
    [x0, middle],
    [middle, x1],
  ]) {
    const quad = (p: number, q: number, clay: boolean) =>
      sheet(
        b,
        [
          [
            [p, z0],
            [q, z0],
            [q, z0 + depth],
            [p, z0 + depth],
          ],
        ],
        clay,
      );
    quad(l, l + 3.8, true);
    quad(l + 3.8, r - 3.8, false);
    quad(r - 3.8, r, true);
    for (const s of [0.33, 0.67])
      for (const x of [l + 2, r - 2])
        facing(
          b,
          [
            absolute([x - 0.2, z0 + depth * s - 0.25], top + 0.02),
            absolute([x + 0.2, z0 + depth * s - 0.25], top + 0.02),
            absolute([x + 0.2, z0 + depth * s + 0.25], top + 0.02),
            absolute([x - 0.2, z0 + depth * s + 0.25], top + 0.02),
          ],
          [0, 1, 0],
          chalk,
          finish.paint,
        );
    const f = frame(b, [l + 4, z0 + depth - 0.2], [r - 4, z0 + depth - 0.2], false, 0);
    f.box(0, f.length, level + 0.42, level + 0.48, 0.1, 0.5, 0x8a5a36, finish.wood);
    f.box(0, f.length, level + 2.15, level + 2.25, -0.2, 1.5, green, finish.metal);
    for (let u = 0; u <= f.length; u += f.length / 5)
      f.box(u - 0.04, u + 0.04, level, level + 2.2, 1.35, 1.43, steel, finish.metal);
  }
  const f = frame(b, [middle, z0], [middle, z0 + depth], false, 0);
  f.box(0, depth, level, level + 1.9, -0.08, 0.08, pad, finish.canvas);
}

function poles(b: Batch) {
  for (const [[u, v], low, high, screen] of [
    [[94.1, 0], monster.height, monster.height + 7, 1],
    [[0, 91.6], 0, 12.5, 1],
  ] as [[number, number], number, number, number][]) {
    const p = local(u, v),
      q = local(u + (u ? 0 : -1), v + (v ? 0 : -1));
    const f = frame(b, p, q, false, 0);
    f.box(-0.09, 0.09, level + low, level + high, -0.09, 0.09, yellow, finish.enamel);
    for (let y = low + 2; y < high; y += 0.35)
      f.box(0, screen, level + y, level + y + 0.025, -0.012, 0.012, yellow, finish.enamel);
    f.box(
      screen - 0.03,
      screen,
      level + low + 2,
      level + high,
      -0.015,
      0.015,
      yellow,
      finish.enamel,
    );
  }
}
