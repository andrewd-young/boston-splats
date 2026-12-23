import { panelUV } from "../../render/signs.ts";
import { random, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

// Long front of the mapped stands, with aisles between seating sections.
const a: Point = [286.04, -1925.34],
  end: Point = [346.11, -2039.15];
const length = Math.hypot(end[0] - a[0], end[1] - a[1]);
const dx = (end[0] - a[0]) / length,
  dz = (end[1] - a[1]) / length;
const rows = 5,
  tread = 1,
  depth = rows * tread,
  rise = 0.37;
const point = (u: number, d: number): Point => [a[0] + dx * u + dz * d, a[1] + dz * u - dx * d];
// Short half-steps break up the long banks of cast stone.
const bays = 6,
  bay = length / bays,
  aisle = 1.6;
const poles: Point[] = [];
for (const u of [10, 45, 80, 115]) poles.push(point(u, -1.2));
for (const u of [4, 54, 104]) poles.push(point(u, -86));

export const clemente: Landmark = {
  id: "clemente",
  name: "Roberto Clemente Field",
  anchor: [348, -1952],
  viewDistance: 350,
  walkways: [
    [
      [
        point(-2, depth + 0.6),
        point(-2, -4),
        point(111, -4),
        point(length + 1, -15),
        point(length + 1, depth + 0.6),
      ],
    ],
  ],
  support(x, z) {
    const u = (x - a[0]) * dx + (z - a[1]) * dz,
      d = (x - a[0]) * dz - (z - a[1]) * dx;
    if (u >= 0 && u < length && d >= 0 && d < depth) {
      const step = u % bay < aisle ? 0.5 : 1;
      return (Math.floor(d / (step * tread)) + 1) * rise * step;
    }
    if (u > 136.9 && u < 138.2 && Math.abs(d + 43) < 2.6) return null;
    if (poles.some(([px, pz]) => Math.abs(x - px) < 0.42 && Math.abs(z - pz) < 0.42)) return null;
  },
  asset(b) {
    const { box } = frame(b, a, end);
    const steel = 0x626967,
      rand = random("Clemente stands");
    const stone = [0xaaa295, 0xb1a99e, 0xb5aea1, 0xaaa59d];
    for (let j = 0; j < bays; j++) {
      const start = j * bay;
      for (let i = 0; i < rows; i++) {
        const y = (i + 1) * rise;
        for (const t of [0, 0.5])
          box(
            start,
            start + aisle,
            -0.09,
            y - (0.5 - t) * rise,
            (i + t) * tread,
            (i + t + 0.5) * tread,
            0x9e988d,
            finish.concrete,
          );
        const size = (bay - aisle) / 8;
        for (let k = 0; k < 8; k++) {
          const l = start + aisle + k * size,
            r = l + size;
          const color = stone[Math.floor(rand() * stone.length)];
          box(l, r, -0.1, y - 0.07, i * tread + 0.025, (i + 1) * tread, 0x817b74, finish.granite);
          box(
            l + 0.007,
            r - 0.007,
            y - 0.07,
            y,
            i * tread,
            (i + 1) * tread,
            color,
            finish.concrete,
          );
        }
      }
    }
    for (const [i, p] of poles.entries()) {
      const f = frame(b, p, [p[0] + dx, p[1] + dz]),
        side = i < 4 ? -1 : 1;
      f.box(-0.4, 0.4, -0.2, 0.72, -0.4, 0.4, 0x99968b, finish.concrete);
      f.box(-0.14, 0.14, 0.72, 21, -0.14, 0.14, 0x878d8a, finish.metal);
      for (const y of [19.7, 20.65]) {
        f.box(-2.3, 2.3, y, y + 0.1, -0.09, 0.09, steel, finish.metal);
        for (let j = -2; j <= 2; j++) {
          const x = j * 0.88;
          f.box(x - 0.36, x + 0.36, y - 0.29, y + 0.32, -0.3, 0.3, 0x4a5253, finish.metal);
          f.box(
            x - 0.31,
            x + 0.31,
            y - 0.24,
            y + 0.27,
            side * 0.32 - 0.02,
            side * 0.32 + 0.02,
            0xe5e1d3,
            finish.paint,
          );
        }
      }
    }
    // Low equipment at the end of the oval keeps the full sideline clear.
    const board = frame(b, point(137.5, -43), point(137.5, -42));
    for (const u of [-1.8, 1.8])
      board.box(u - 0.065, u + 0.065, -0.1, 2.2, -0.06, 0.06, steel, finish.metal);
    board.box(-2.5, 2.5, 0.6, 2.48, -0.18, 0.12, 0x1d3348, finish.metal);
    board.face(-2.36, 2.36, 1.86, 2.39, 0.13, 0xffffff, 14);
    panelUV(b, 33);
    for (const u of [-1.85, -0.52, 0.12, 1.45]) {
      for (const y of [0.82, 1.23, 1.64]) board.box(u, u + 0.4, y, y + 0.045, 0.12, 0.14, 0x694332);
      for (const x of [u, u + 0.36]) board.box(x, x + 0.04, 0.82, 1.68, 0.12, 0.14, 0x694332);
    }
  },
};
