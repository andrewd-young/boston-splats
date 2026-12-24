import { random, type Point } from "../../generation/geography.ts";
import type { Landmark, Section } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

// Arch chord and lawn-facing normal inferred from OSM way 832645690.
const anchor: Point = [-713.7, 514.2],
  c = 0.56,
  s = Math.sqrt(1 - c * c);
function plan(u: number, d: number): Point {
  return [anchor[0] + c * u + s * d, anchor[1] + s * u - c * d];
}
export const concertLawn: Section = {
  id: "concert-lawn",
  parkTrees: false,
  area: [
    [[plan(-22, -18), plan(22, -18), plan(26, 22), plan(18, 69), plan(-18, 69), plan(-26, 22)]],
  ],
};
const stage = 1.92;
const apron = 4.6;
const tread = 0.44;
const steps = Array.from({ length: 12 }, (_, j) => ({
  edge: apron + (12 - j) * tread,
  height: ((j + 1) * stage) / 12,
  width: j < 4 ? 22 : 5.5,
}));
export const hatch: Landmark = {
  id: "hatch-shell",
  name: "Hatch Memorial Shell",
  anchor,
  support(x, z) {
    const u = Math.abs((x - anchor[0]) * c + (z - anchor[1]) * s),
      d = (x - anchor[0]) * s - (z - anchor[1]) * c;
    if (d < 0 && Math.abs(Math.hypot(u, d) - 16) < 0.7) return null;
    if (u <= 22 && d >= -5 && d <= apron) {
      if (u > 15.4 && d < 2.6) return null;
      return stage;
    }
    if (d < 0 && Math.hypot(u, d) < 16) return stage;
    for (let j = steps.length - 1; j >= 0; j--)
      if (u <= steps[j].width && d >= apron && d <= steps[j].edge) return steps[j].height;
  },
  asset(b) {
    const { box, at } = frame(b, anchor, plan(1, 0)),
      rand = random("shell parquet");
    const stone = 0xb39b83,
      metal = 0x303037;
    box(-22, 22, -0.35, stage, -5, apron, stone, finish.granite);
    for (const { edge, height, width } of steps)
      box(-width, width, -0.34, height, edge - tread, edge, 0xc3ac93, finish.granite);
    for (const side of [-1, 1]) {
      const u = side * 13.75;
      box(
        u - 8.25,
        u + 8.25,
        -0.34,
        steps[3].height,
        apron,
        steps[3].edge - tread,
        stone,
        finish.granite,
      );
    }
    const n = 64;
    const angleStep = Math.PI / n;
    const liningRadius = 15.45;
    const arc = (i: number, r: number, d: number) =>
      at(r * Math.cos(i * angleStep), stage + r * Math.sin(i * angleStep), d);
    function dome(i: number, j: number, r: number) {
      const angle = j * angleStep;
      return arc(i, r * Math.cos(angle), -r * Math.sin(angle));
    }
    // Terminate the timber floor against the rear edge of the granite apron.
    const cut = Math.asin(5 / 16.25);
    const floorStart = b.courses.length;
    b.cap(
      [
        Array.from({ length: n + 1 }, (_, i) => {
          const a = cut + ((Math.PI - 2 * cut) * i) / n;
          return plan(16.25 * Math.cos(a), -16.25 * Math.sin(a));
        }),
      ],
      stage,
      0x8f6950,
      finish.timber,
    );
    for (let k = floorStart; k < b.courses.length; k += 3) {
      const x = b.courses[k] - anchor[0];
      const z = b.courses[k + 1] - anchor[1];
      b.courses[k] = s * x - c * z;
      b.courses[k + 1] = c * x + s * z;
    }
    const floor = (j: number, h: number) =>
      at(16.25 * Math.cos(j * angleStep), h, -16.25 * Math.sin(j * angleStep));
    // Fold every other stave into the adjacent course, closing both ends.
    const stagger = (k: number, l: number) => l + (k % 2 && l > 0 && l < 32 ? 0.68 : 0);
    for (let i = 0; i < n; i++) {
      b.quad(
        floor(i, -0.3),
        floor(i + 1, -0.3),
        floor(i + 1, stage),
        floor(i, stage),
        stone,
        finish.granite,
      );

      for (let j = 0; j < 32; j++) {
        const shade = (1 - (0.46 * j) / 32) * (0.85 + 0.15 * rand()) * (i % 2 ? 0.92 : 1);
        const wood =
          (Math.floor(164 * shade) << 16) + (Math.floor(97 * shade) << 8) + Math.floor(58 * shade);
        const first = b.courses.length;
        b.quad(
          dome(i, stagger(i, j), liningRadius),
          dome(i + 1, stagger(i + 1, j), liningRadius),
          dome(i + 1, stagger(i + 1, j + 1), liningRadius),
          dome(i, stagger(i, j + 1), liningRadius),
          wood,
          finish.timber,
        );
        // Measure across the arch and along the dome to keep grain on the wood.
        for (let v = 0; v < 4; v++) {
          const k = i + (v === 1 || v === 2 ? 1 : 0);
          const angle = stagger(k, j + (v >= 2 ? 1 : 0)) * angleStep;
          b.courses[first + 3 * v] = (k - n / 2) * angleStep * liningRadius * Math.cos(angle);
          b.courses[first + 3 * v + 1] = angle * liningRadius;
        }
        if (j % 6 === 0 && j > 0) {
          const r = liningRadius * Math.cos(j * angleStep),
            d = -liningRadius * Math.sin(j * angleStep);
          b.quad(
            arc(i, r, d),
            arc(i + 1, r, d),
            arc(i + 1, r - 0.19, d),
            arc(i, r - 0.19, d),
            0x472618,
          );
          b.quad(
            arc(i, r - 0.19, d),
            arc(i + 1, r - 0.19, d),
            arc(i + 1, r - 0.19, d - 0.21),
            arc(i, r - 0.19, d - 0.21),
            0x75391d,
          );
        }
      }
      for (let j = 0; j < 32; j += 2) {
        const copper = [0x876966, 0x937774, 0x957b77, 0x866e6a][Math.floor(rand() * 4)];
        b.quad(
          dome(i, j, 16.28),
          dome(i, j + 2, 16.28),
          dome(i + 1, j + 2, 16.28),
          dome(i + 1, j, 16.28),
          0x473e39,
        );
        b.quad(
          dome(i + 0.02, j + 0.02, 16.3),
          dome(i + 0.02, j + 1.98, 16.3),
          dome(i + 0.98, j + 1.98, 16.3),
          dome(i + 0.98, j + 0.02, 16.3),
          copper,
          finish.metal,
        );
      }
      for (const [r, t, d, color] of [
        [15.45, 15.64, 0.44, metal],
        [15.64, 16.15, 0.32, stone],
        [16.15, 16.4, 0.19, 0x544944],
      ]) {
        b.quad(
          arc(i, r, d),
          arc(i, t, d),
          arc(i + 1, t, d),
          arc(i + 1, r, d),
          color,
          finish.litTrim,
        );
        for (const radius of [r, t])
          b.quad(
            arc(i, radius, d),
            arc(i + 1, radius, d),
            arc(i + 1, radius, 0),
            arc(i, radius, 0),
            color,
          );
      }
    }
    for (const side of [-1, 1]) {
      const u = side * 18.9;
      box(u - 3.1, u + 3.1, stage, 3.55, -5, 2.6, stone, finish.granite);
      box(u - 3.2, u + 3.2, 3.55, 3.74, -5, 2.7, 0xc7b399, finish.granite);
      for (let j = 0; j < 8; j++) {
        const y = 3.75 + j * 0.43;
        box(u - 0.88, u + 0.88, y, y + 0.405, 0.45, 1.67, 0x202125, finish.metal);
      }
      for (let j = -5; j <= 5; j++) {
        const x = u + j * 0.214;
        box(x - 0.029, x + 0.029, 3.74, 7.35, 1.76, 1.84, metal);
      }
      for (const y of [3.76, 5.5, 7.28]) box(u - 1.12, u + 1.12, y, y + 0.08, 0.34, 1.88, metal);
      for (let i = 0; i < 7; i++) {
        const x = side * (6.7 + i * 2.15);
        box(x - 0.92, x + 0.92, 0.96, 1.29, 4.6, 4.66, 0x79634f, finish.metal);
      }
    }
  },
};
