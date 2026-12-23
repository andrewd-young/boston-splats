import survey from "../../../data/fenway/science-grade.json" with { type: "json" };
import { inside, random, xyz, type Point, type Site } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { frame, finish, type Batch } from "../../render/geometry.ts";

// Work uphill from the mapped stair foot, with positive offsets toward EXP.
const foot: Point = [survey.stairFoot[0], survey.stairFoot[1]];
const angle = Math.atan2(survey.landing[1] - foot[1], survey.landing[0] - foot[0]),
  c = Math.cos(angle),
  s = Math.sin(angle);
const point = (u: number, v: number): Point => [foot[0] + c * u - s * v, foot[1] + s * u + c * v];
function at(u: number, v: number, y: number) {
  const [x, z] = point(u, v);
  return xyz(x, y, z);
}
// Retain a clear strip along the diagonal walk on the EXP side. The grade
// interpolates between the plaza, stair landings and top of the steel deck.
const edge = (u: number, side: number) => (side < 0 ? -10 - 0.58 * u : 7.4 - 0.23 * u);
const level = (u: number) => 0.105 + (survey.rise - 0.15) * Math.min(1, u / 13);
const sites: Site[] = [];
function plant(kind: string, u: number, v: number, radius: number, y: number) {
  const [x, z] = point(u, v);
  sites.push({ kind, x, z, radius, level: y, garden: true });
}
for (const side of [-1, 1]) {
  const rand = random("bridge garden " + side);
  for (let u = 0.65; u < 12; u += 1.15) {
    for (let d = 3; d < Math.abs(edge(u, side)) - 0.4; d += 1.1) {
      if (rand() < 0.27) continue;
      const t = u + rand() * 0.48;
      const tuft = rand() < 0.45;
      plant(
        tuft ? "tuft" : "shrub",
        t,
        side * (d + rand() * 0.4),
        0.73 + rand() * 0.96,
        level(t) - 0.09,
      );
    }
  }
}
for (const [u, v, r] of [
  [12, -5, 2.4],
  [10, -13, 2.1],
  [8, 3.9, 1.9],
  [5, -10, 1.7],
])
  plant("tree", u, v, r, level(u) - 0.07);
for (const [u, v] of [
  [12, -3.3],
  [11, -7],
  [11, -14.8],
  [12, 3.5],
  [6, -11],
])
  plant("yew", u, v, 1.6, level(u) - 0.12);

// Long planting islands follow the EXP frontage, leaving the lateral walk open.
const islands = [[-12, 23.6, 4.2, 1.8]];
const islandHeight = (r: number) => 0.19 + 0.67 * (1 - r);
for (const [u, v, l, w] of islands) {
  const rand = random("island" + u);
  plant("tree", u, v, 2.7, islandHeight(0) - 0.08);
  for (let i = 1; i < 44; i++) {
    const r = 0.91 * Math.sqrt(i / 44),
      a = i * 2.4;
    const d = l * r * Math.cos(a);
    plant(
      rand() < 0.45 ? "tuft" : "shrub",
      u + d,
      v - 0.36 * d + w * r * Math.sin(a),
      0.84 + rand() * 0.9,
      islandHeight(r) - 0.1,
    );
  }
}
function beds(b: Batch) {
  for (const [u, v, l, w] of islands) {
    function rim(i: number, h: number) {
      const a = (i * Math.PI) / 16,
        d = l * Math.cos(a);
      return at(u + d, v - 0.36 * d + w * Math.sin(a), h);
    }
    for (let i = 0; i < 32; i++) {
      b.quad(rim(i, 0), rim(i + 1, 0), rim(i + 1, 0.19), rim(i, 0.19), 0x85776a, finish.granite);
      const center = at(u, v, islandHeight(0));
      b.quad(rim(i, 0.19), rim(i + 1, 0.19), center, center, 0x563524, finish.soil);
    }
  }
}
function banks(b: Batch) {
  const a = 0,
    h = 13;
  for (const side of [-1, 1]) {
    const inner = 2.41 * side;
    const l = edge(a, side),
      r = edge(h, side);
    const p = (u: number, v: number) => at(u, v, level(u));
    const line = (v: number, w: number) =>
      b.quad(at(a, v, -0.04), at(h, w, -0.04), p(h, w), p(a, v), 0x958778, finish.concrete);
    line(l, r);
    line(inner, inner);
    const gravel = inner + 0.36 * side;
    b.quad(p(a, inner), p(h, inner), p(h, gravel), p(a, gravel), 0xd1bda0, finish.ballast);
    b.quad(p(a, gravel), p(h, gravel), p(h, r), p(a, l), 0x604131, finish.soil);
    for (const u of [a, h]) {
      const v = edge(u, side);
      b.quad(
        at(u, inner, 0),
        at(u, v, 0),
        at(u, v, level(u)),
        at(u, inner, level(u)),
        0xb3afa3,
        finish.granite,
      );
    }
  }
}
// A low curved seat surrounds each shade tree, leaving the stair axis clear.
const seats = [
  [-9, 7.4],
  [-18, 10.2],
];
// Bands sweep from the base of the steps toward Columbus, turning with ISEC.
const inlays = Array.from({ length: 8 }, (_, i) => {
  const curve = (offset: number) =>
    Array.from({ length: 41 }, (_, j) => {
      const t = j / 40;
      return point(-0.12 - 37 * t, offset + 4 * Math.sin(5 * t) + 13 * t * t);
    });
  const v = 3.1 * i - 10;
  return [[...curve(v), ...curve(v + 1.55).reverse()]];
});
for (const [u, v] of seats) plant("tree", u, v, 2.35, 0);
function plaza(b: Batch) {
  for (const [u, v] of seats) {
    const arc = (i: number, r: number, y: number) =>
      at(u + r * Math.sin(i * 0.16), v - r * Math.cos(i * 0.16), y);
    for (let i = -8; i < 8; i++) {
      const slab = (r: number, y: number, R: number, Y: number) =>
        b.quad(
          arc(i, r, y),
          arc(i + 1, r, y),
          arc(i + 1, R, Y),
          arc(i, R, Y),
          0xd8cbbc,
          finish.concrete,
        );
      slab(1.52, 0, 1.52, 0.46);
      slab(1.52, 0.46, 2.24, 0.46);
      slab(2.24, 0.46, 2.24, 0);
    }
    for (const i of [-8, 8])
      b.quad(
        arc(i, 1.52, 0),
        arc(i, 2.24, 0),
        arc(i, 2.24, 0.46),
        arc(i, 1.52, 0.46),
        0xd8cbbc,
        finish.concrete,
      );
    const ring = Array.from({ length: 24 }, (_, i) =>
      point(u + 1.42 * Math.cos((i * Math.PI) / 12), v + 1.42 * Math.sin((i * Math.PI) / 12)),
    );
    b.cap([ring], 0.025, 0x573d2e, finish.soil);
  }
}
// Stair-local metres. Follow the ISEC loop around the curved facade and
// flare toward EXP. The break in the screen is the end section of the bridge.
const outer: Point[] = [
  [27.09, -0.102],
  [29.6, -4.4],
  [30.5, -8],
  [30.4, -11],
  [29.6, -15],
  [29, -19],
  [28.5, -25],
  [28, -29],
  [27, -33],
  [25, -37],
  [23, -40],
  [20, -42.6],
  [17, -44],
  [14, -44.5],
  [11, -44],
  [8, -43],
  [4.7, -41.6],
];
const expSide: Point[] = [
  [28.42, 4.51],
  [28, 7.6],
];
const rim: Point[] = [
  ...outer,
  [6, -37.4],
  [13, -37.6],
  [18, -35],
  [19.6, -31],
  [18, -27],
  [12.98, -21],
  [12.98, -2.4],
  [12.98, 2.4],
  [12.13, 4.77],
  [12.91, 7.77],
  [9, 8.75],
  [6, 9.65],
  [3, 10.5],
  [3, 21.1],
  ...expSide.slice().reverse(),
];
const terrace = rim.map(([u, v]) => point(u, v));
const upperBeds = [
  [24.59, -3.84, 2.55, 1.6],
  [21.86, -18.92, 2.25, 2],
  [17, 3.4, 2.55, 1.46],
  [24, -10.7, 3.3, 4.5],
  [8, 11.25, 4.7, 1.35],
];
for (const [u, v, l, w] of upperBeds) {
  const rand = random("upper garden " + u);
  plant(u === 17 ? "yew" : "tree", u, v, 2.2, survey.rise + 0.24);
  for (let i = 1; i < 28; i++) {
    const r = Math.sqrt(i / 28) * 0.86;
    plant(
      i % 3 ? "shrub" : "tuft",
      u + l * r * Math.cos(i * 2.4),
      v + w * r * Math.sin(i * 2.4),
      0.7 + 0.6 * rand(),
      survey.rise + 0.23,
    );
  }
}
function upperPlaza(b: Batch) {
  const y = survey.rise;
  b.cap([terrace], y, 0xc7bbab, finish.concrete);
  for (let i = 0; i < terrace.length - 1; i++) {
    if (i === outer.length + 6 || i === outer.length + 8) continue; // stair and ramp mouths
    const f = frame(b, terrace[i], terrace[i + 1]);
    f.face(0, f.length, -0.07, y, 0, 0x978778, finish.concrete);
  }
  for (const [a, c] of [
    [point(13, -21), point(13, -2.4)],
    [point(13, 2.4), point(12.13, 4.77)],
    [point(3, 10.5), point(3, 21)],
  ]) {
    const f = frame(b, a, c);
    const n = Math.ceil(f.length / 1.5);
    for (let i = 0; i <= n; i++) {
      const t = (i * f.length) / n;
      f.box(t - 0.024, t + 0.024, y, y + 0.99, -0.025, 0.025, 0xa7a8a4, finish.metal);
    }
    for (const h of [0.12, 0.96])
      f.box(0, f.length, y + h, y + h + 0.045, -0.032, 0.032, 0xa7a8a4, finish.metal);
  }
  for (const path of [outer, expSide]) {
    for (let i = 1; i < path.length; i++) {
      const f = frame(b, point(...path[i - 1]), point(...path[i]));
      const count = Math.ceil(f.length / 1.36);
      f.box(0, f.length, y, y + 0.22, -0.11, 0.11, 0x733d2b, finish.metal);
      for (let j = 0; j < count; j++) {
        const a = (j * f.length) / count,
          d = ((j + 1) * f.length) / count - 0.035;
        const h = (x: number) => y + 1.53 + 0.72 * Math.max(0, 1 - (i - 1 + x / f.length) / 4);
        b.quad(
          f.at(a, y + 0.2, 0),
          f.at(d, y + 0.2, 0),
          f.at(d, h(d), 0.18),
          f.at(a, h(a), 0.18),
          j % 2 ? 0xa85d3f : 0x995034,
          finish.metal,
        );
        b.quad(
          f.at(d, y + 0.2, 0),
          f.at(d, h(d), 0.18),
          f.at(d, h(d), 0.1),
          f.at(d, y + 0.2, -0.08),
          0x572e21,
          finish.metal,
        );
      }
    }
  }
  for (const [u, v, l, w] of upperBeds) {
    const ring = Array.from({ length: 32 }, (_, i) =>
      point(u + l * Math.cos((i * Math.PI) / 16), v + w * Math.sin((i * Math.PI) / 16)),
    );
    b.cap([ring], y + 0.32, 0x523928, finish.soil);
    for (let i = 0; i < ring.length; i++) {
      const f = frame(b, ring[i], ring[(i + 1) % ring.length]);
      f.box(0, f.length, y, y + 0.36, -0.018, 0.018, 0x84452e, finish.metal);
    }
  }
}

export const scienceGarden: Landmark = {
  id: "science-garden",
  name: "Science plaza garden",
  anchor: foot,
  sites,
  inlays,
  support(x, z) {
    const u = (x - foot[0]) * c + (z - foot[1]) * s,
      v = (z - foot[1]) * c - (x - foot[0]) * s;
    if (u > 2 && u < 31 && v > -45 && v < 22 && inside(x, z, terrace)) {
      for (const [a, d, l, w] of upperBeds)
        if (((u - a) / l) ** 2 + ((v - d) / w) ** 2 < 1) return null;
      return survey.rise;
    }
    if (u >= 0 && u <= 13 && v >= edge(u, -1) && v <= edge(u, 1)) return null;
    if (v > 8)
      for (const [a, d, l, w] of islands)
        if (((u - a) / l) ** 2 + ((v - d + 0.36 * (u - a)) / w) ** 2 < 1) return null;
    if (u < 0 && v > 0)
      for (const [a, d] of seats) {
        const r = Math.hypot(u - a, v - d);
        if (r < 1.43 || (r < 2.26 && v < d - 0.26 * r)) return null;
      }
  },
  asset(b) {
    upperPlaza(b);
    banks(b);
    beds(b);
    plaza(b);
  },
};
