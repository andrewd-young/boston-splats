import profile from "../../../data/fenway/rail-grade.json" with { type: "json" };
import { type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { corridor, railing, type Corridor } from "../../streets/corridor.ts";
import { rail } from "../../streets/lightRail.ts";
import { finish, frame } from "../../render/geometry.ts";

// Approximate the five parallel lines from Carter Fields to Ruggles.
const alignment = {
  start: profile.start as Point,
  end: profile.end as Point,
  crossings: [],
} satisfies Corridor;
const { band, along, across, point, length } = corridor(alignment);
const half = 11.5;
const step = length / (profile.bed.length - 1);
function bed(u: number) {
  const t = u / step,
    i = Math.min(Math.floor(t), profile.bed.length - 2);
  return profile.bed[i] + (t - i) * (profile.bed[i + 1] - profile.bed[i]);
}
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
    const { box } = f;
    // The track bed has its own vertical alignment, independent of street grade.
    const at = (u: number, y: number, d: number): [number, number, number] => {
      const [x, z] = point(u, d);
      return [x, bed(u) + y, -z];
    };
    for (const side of [-1, 1]) {
      const d = side * half;
      for (let i = 0; i < profile.bed.length - 1; i++) {
        box(i * step, (i + 1) * step, -4, 0.25, d - 0.16, d + 0.16, 0x888171, finish.concrete);
        railing(f, i * step, (i + 1) * step, d, 0.25);
      }
    }
    for (const x of [0, length]) box(x - 0.16, x + 0.16, -4, 0, -half, half, 0x28221f);
    for (let line = -2; line <= 2; line++) {
      const center = line * 4.6;
      const l = center - 2.3,
        r = center + 2.3;
      for (let i = 0; i < profile.bed.length - 1; i++) {
        const a = i * step,
          c = (i + 1) * step;
        const offset = b.courses.length;
        b.quad(
          at(a, 0, l),
          at(c, 0, l),
          at(c, 0, r),
          at(a, 0, r),
          0xb8aaa0,
          finish.ballast,
          a,
          step,
        );
        for (let k = 0; k < 4; k++) b.courses[offset + 3 * k + 1] = 1.96 + (k < 2 ? -2.3 : 2.3);
        for (const side of [-1, 1]) rail(b, at, a, c, center + side * 0.7175, -0.11);
      }
      for (let u = 0; u < length - 0.21; u += 0.67) {
        const i = b.courses.length;
        b.quad(
          at(u, 0.05, center - 1.32),
          at(u + 0.21, 0.05, center - 1.32),
          at(u + 0.21, 0.05, center + 1.32),
          at(u, 0.05, center + 1.32),
          0x695045,
          finish.timber,
          u,
          0.21,
        );
        b.courses[i + 7] = b.courses[i + 10] = -0.82;
      }
    }
    for (let u = 12; u < length; u += 29) {
      if (Math.abs(u - along(934, -1335)) < 20) continue;
      for (const d of [-10.7, 10.7])
        box(u, u + 0.24, -3.56, 2.9, d - 0.14, d + 0.14, 0x4b4946, finish.metal);
      box(u, u + 0.24, 2.64, 2.9, -11, 11, 0x474743, finish.metal);
    }
  },
};
