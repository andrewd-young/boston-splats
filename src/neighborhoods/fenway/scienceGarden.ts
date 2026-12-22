import { random, xyz, type Point, type Site } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, type Batch } from "../../render/geometry.ts";

// Work uphill from the mapped stair foot, with positive offsets toward EXP.
const foot: Point = [971.43, -1289.8];
const angle = Math.atan2(-18.91, -13.04),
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
const level = (u: number) => 0.105 + 3.65 * Math.min(1, u / 13);
const sites: Site[] = [];
function plant(kind: string, u: number, v: number, radius: number, y: number) {
  const [x, z] = point(u, v);
  sites.push({ kind, x, z, radius, level: y, garden: true });
}
for (const side of [-1, 1]) {
  const rand = random("bridge garden " + side);
  for (let u = 0.65; u < 16; u += 1.15) {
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
  [14, -13, 2.1],
  [8, 3.9, 1.9],
  [5, -10, 1.7],
])
  plant("tree", u, v, r, level(u) - 0.07);
for (const [u, v] of [
  [12, -3.3],
  [13, -7],
  [14, -14.8],
  [12, 3.5],
  [6, -11],
])
  plant("yew", u, v, 1.6, level(u) - 0.12);

// Long planting islands follow the EXP frontage, leaving the lateral walk open.
const islands = [
  [9, 12.8, 6, 2.55],
  [-10, 21.8, 4.8, 2.25],
];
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
  for (const side of [-1, 1]) {
    const inner = 2.41 * side;
    for (const [a, h] of [
      [0, 13],
      [13, 16.5],
    ]) {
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
    }
    for (const u of [0, 16.5]) {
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
export const scienceGarden: Landmark = {
  id: "science-garden",
  name: "Science plaza garden",
  anchor: foot,
  sites,
  inlays,
  support(x, z) {
    const u = (x - foot[0]) * c + (z - foot[1]) * s,
      v = (z - foot[1]) * c - (x - foot[0]) * s;
    if (u >= 0 && u <= 16.5 && v >= edge(u, -1) && v <= edge(u, 1)) return null;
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
    banks(b);
    beds(b);
    plaza(b);
  },
};
