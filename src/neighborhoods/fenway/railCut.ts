import type { Landmark } from "../../generation/neighborhood.ts";
import { corridor, railing, type Corridor } from "../../streets/corridor.ts";
import { rail } from "../../streets/lightRail.ts";
import { finish, frame } from "../../render/geometry.ts";

// Approximate the five parallel lines from Carter Fields to Ruggles.
const alignment = { start: [750, -990], end: [990, -1446], crossings: [] } satisfies Corridor;
const { band, along, across, point, length } = corridor(alignment);
const half = 11.5;
export const railCut: Landmark = {
  id: "ruggles-cut",
  name: "Southwest Corridor",
  anchor: point(length / 2, 0),
  excavation: band(0, length, -half, half),
  replacesPiers: (s) => !!s.screened && Math.abs(across(...s.a)) < 22,
  support(x, z) {
    const u = along(x, z);
    if (u > 0 && u < length && Math.abs(across(x, z)) < half + 0.15) return null;
  },
  asset(b) {
    const f = frame(b, alignment.start, alignment.end);
    const { box, at } = f;
    for (const side of [-1, 1]) {
      const d = side * half;
      box(0, length, -4, 0.25, d - 0.16, d + 0.16, 0x888171, finish.concrete);
      railing(f, 0, length, d, 0.25);
    }
    for (const x of [0, length]) box(x - 0.16, x + 0.16, -4, 0, -half, half, 0x28221f);
    for (let line = -2; line <= 2; line++) {
      const center = line * 4.6;
      const l = center - 2.3,
        r = center + 2.3;
      const offset = b.courses.length;
      b.quad(
        at(0, -3.51, l),
        at(length, -3.51, l),
        at(length, -3.51, r),
        at(0, -3.51, r),
        0xb8aaa0,
        finish.ballast,
        0,
        length,
      );
      for (let k = 0; k < 4; k++) b.courses[offset + 3 * k + 1] = 1.96 + (k < 2 ? -2.3 : 2.3);
      for (let u = 0; u < length - 0.21; u += 0.67) {
        const i = b.courses.length;
        b.quad(
          at(u, -3.46, center - 1.32),
          at(u + 0.21, -3.46, center - 1.32),
          at(u + 0.21, -3.46, center + 1.32),
          at(u, -3.46, center + 1.32),
          0x695045,
          finish.timber,
          u,
          0.21,
        );
        b.courses[i + 7] = b.courses[i + 10] = -0.82;
      }
      for (const side of [-1, 1]) rail(b, at, 0, length, center + side * 0.7175, 3.4);
    }
    for (let u = 12; u < length; u += 29) {
      if (Math.abs(u - along(934, -1335)) < 20) continue;
      for (const d of [-10.7, 10.7])
        box(u, u + 0.24, -3.56, 2.9, d - 0.14, d + 0.14, 0x4b4946, finish.metal);
      box(u, u + 0.24, 2.64, 2.9, -11, 11, 0x474743, finish.metal);
    }
  },
};
