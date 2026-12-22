import type { Landmark } from "../../generation/neighborhood.ts";
import { frame, finish } from "../../render/geometry.ts";
import { random } from "../../generation/geography.ts";

const east = -625,
  west = -1210,
  z = -952;
export const harvard: Landmark = {
  id: "harvard-bridge",
  name: "Harvard Bridge",
  anchor: [(east + west) / 2, z],
  viewDistance: 1350,
  // The pedestrian connection splits the level run into several spans.
  replacesPiers: ({ a, b }) => a[1] === z && b[1] === z && a[0] <= east && b[0] >= west,
  asset(batch) {
    const { at, box, length } = frame(batch, [east, z], [west, z]);
    const pitch = length / 25,
      iron = 0x26323a,
      steel = 0x586372;
    const rand = random("granite courses");
    const girders = [-9.8, -5, 0, 5, 9.8];
    for (let i = 1; i < 25; i++) {
      const u = i * pitch;
      // A continuous masonry wall with semicircular cutwaters at both ends.
      function course(radius: number, base: number, top: number, color: number, wet = false) {
        const ring: { x: number; d: number }[] = [];
        for (const side of [1, -1]) {
          for (let j = 0; j <= 12; j++) {
            const angle = (j * Math.PI) / 12;
            const x = u + side * radius * Math.cos(angle),
              d = side * (10.5 + radius * Math.sin(angle));
            ring.push({ x, d });
          }
        }
        const cap = ring.map(({ x, d }): [number, number] => [east - x, z + d]);
        batch.cap([cap], top, color, finish.granite);
        ring.forEach(({ x, d }, k) => {
          const { x: v, d: w } = ring[(k + 1) % ring.length];
          batch.quad(
            at(x, base, d),
            at(v, base, w),
            at(v, top, w),
            at(x, top, d),
            color,
            wet ? finish.granite : finish.litTrim,
          );
        });
      }
      course(1.68, -1.55, -0.27, 0x635f55, true);
      for (let j = 0; j < 7; j++) {
        const y = -0.27 + j * 0.51;
        course(
          1.53 - 0.025 * j + 0.018 * rand(),
          y,
          y + 0.51,
          [0xa79c8b, 0x998f82, 0xb3a997][Math.floor(rand() * 3)],
        );
      }
      course(1.51, 3.3, 3.76, 0xbdb4a6);
      for (const d of girders)
        box(u - 0.76, u + 0.76, 3.76, 4.33, d - 0.57, d + 0.57, iron, finish.metal);
    }
    for (let i = 0; i < 25; i++) {
      const l = i * pitch;
      const height = (t: number) => 4.25 + 5.6 * t * (1 - t);
      for (const d of girders) {
        for (let j = 0; j < 12; j++) {
          const x = l + (pitch * j) / 12,
            y = height(j / 12),
            v = l + (pitch * (j + 1)) / 12,
            h = height((j + 1) / 12);
          batch.quad(at(x, y, d), at(v, h, d), at(v, 6.34, d), at(x, 6.34, d), steel, finish.metal);
          batch.quad(
            at(x, y, d - 0.29),
            at(v, h, d - 0.29),
            at(v, h, d + 0.29),
            at(x, y, d + 0.29),
            iron,
          );
          for (const side of [-0.29, 0.29])
            batch.quad(
              at(x, y, d + side),
              at(v, h, d + side),
              at(v, h + 0.125, d + side),
              at(x, y + 0.125, d + side),
              iron,
            );
          if (j % 2 === 0) box(x - 0.06, x + 0.06, y + 0.06, 6.35, d - 0.205, d + 0.205, iron);
        }
      }
      for (const side of [-1, 1]) {
        const d = side * 8.25;
        for (let j = 0; j < 3; j++) {
          const x = l + (j * pitch) / 3;
          batch.quad(
            at(x, 7.016, side * 3.92),
            at(x + 2.9, 7.016, side * 3.92),
            at(x + 2.9, 7.016, side * 4.04),
            at(x, 7.016, side * 4.04),
            0xe2ddcb,
            finish.roadPaint,
          );
          box(x - 0.07, x + 0.07, 7, 7.68, d - 0.06, d + 0.06, steel);
        }
        box(l, l + pitch, 7.53, 7.76, d - 0.13, d + 0.13, 0x999998, finish.metal);
        box(l - 0.11, l + 0.11, 7, 13.2, d - 0.11, d + 0.11, iron);
        box(l - 0.2, l + 0.2, 7, 7.94, d - 0.2, d + 0.2, iron);
        box(l - 0.09, l + 0.09, 13.12, 13.24, d - 1.7, d + 1.7, iron);
        for (const offset of [-1.55, 1.55])
          box(
            l - 0.19,
            l + 0.19,
            12.98,
            13.14,
            d + offset - 0.32,
            d + offset + 0.32,
            0xffedc4,
            finish.illuminated,
          );
      }
    }
  },
};
