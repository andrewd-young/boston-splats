import type { Landmark } from "../../../generation/neighborhood.ts";
import { contains, grade } from "../../../generation/geography.ts";
import { frame, finish } from "../../../render/geometry.ts";
const benches = [-15, -7, 1, 9];

const cascade: NonNullable<Landmark["cascade"]> = {
  origin: [-41.32, 48.5],
  height: 1.24,
  drop: 1.17,
  reach: 0.74,
  spacing: 2.2,
  count: 11,
};
export const plaza: Landmark = {
  id: "terrace",
  cascade,
  name: "Copley Square fountain and terrace",
  anchor: [-31, 36],
  support(x, z) {
    if (x >= -24 && x <= -22 && benches.some((a) => z >= a && z <= a + 6)) return null;
  },
  asset(b, { water }) {
    const basin = water.find((p) => contains([p], -37, 59));
    if (!basin) throw new Error("Missing Copley fountain basin");
    const [rim] = basin;
    const { box } = frame(b, [0, 0], [1, 0]);
    for (const a of benches) {
      box(-24, -22, 0, 0.35, -a - 6, -a, 0xbfb5a7, finish.granite);
      for (let i = 0; i < 6; i++) {
        const x = -22.8 + i * 0.13;
        box(x, x + 0.114, 0.35, 0.47, -a - 5.88, -a - 0.12, 0xb57944, finish.wood);
      }
      for (let i = 0; i < 4; i++)
        box(
          -22.9,
          -22.79,
          0.47 + i * 0.118,
          0.57 + i * 0.118,
          -a - 5.88,
          -a - 0.12,
          0xac703e,
          finish.wood,
        );
    }
    const {
      origin: [x, z],
      height,
      drop,
      spacing,
      count,
      reach,
    } = cascade;
    const first = b.positions.length;
    b.cap(basin, height - drop, 0x57716a, finish.pool);
    // Local coordinates in outlet spacings keep ripple centres attached
    // to the impacts when moving or resizing the fountain.
    for (let i = first; i < b.positions.length; i += 3) {
      b.positions[i + 1] = height - drop + grade(x, z + ((count - 1) * spacing) / 2);
      b.courses[i] = (b.positions[i] - x - reach) / spacing;
      b.courses[i + 1] = (-b.positions[i + 2] - z) / spacing;
    }
    for (let i = 1; i < rim.length; i++) {
      const f = frame(b, rim[i - 1], rim[i]);
      f.box(-0.08, f.length + 0.08, -0.1, 0.17, -0.48, 0.09, 0x736c62, finish.granite);
      const n = Math.ceil(f.length / 1.45);
      for (let j = 0; j < n; j++) {
        f.box(
          (j * f.length) / n + 0.006,
          ((j + 1) * f.length) / n - 0.006,
          0.17,
          0.28,
          -0.52,
          0.12,
          0xb1a699,
          finish.granite,
        );
      }
    }
    const wall = frame(b, [x, z], [x, z + 1]);
    const end = (count - 1) * spacing;
    wall.box(-1.25, end + 1.25, 0, height, -1.55, -0.42, 0x73675e, finish.granite);
    for (let i = 0; i < count; i++) {
      const u = i * spacing;
      wall.box(
        u - spacing / 2 + 0.008,
        u + spacing / 2 - 0.008,
        height,
        height + 0.18,
        -1.58,
        -0.36,
        0xbba99a,
        finish.granite,
      );
      wall.box(u - 0.53, u + 0.53, 0.08, height - 0.12, -0.48, -0.27, 0x50483f, finish.granite);
      for (const side of [-1, 1]) {
        const a = u + side * 0.46;
        wall.box(a - 0.13, a + 0.13, 0.06, height + 0.02, -0.46, -0.14, 0x988473, finish.granite);
        wall.box(a - 0.18, a + 0.18, 0.06, 0.32, -0.48, 0.01, 0x817063, finish.granite);
      }
      wall.box(
        u - 0.28,
        u + 0.28,
        height - 0.16,
        height - 0.03,
        -0.42,
        0.05,
        0x65584b,
        finish.metal,
      );
      wall.box(u - 0.16, u + 0.16, height - 0.035, height + 0.06, -0.42, 0, 0x293432, finish.metal);
    }
    for (const u of [-1.12, end + 1.12]) {
      wall.box(u - 0.35, u + 0.35, 0, 1.65, -1.58, -0.04, 0x968578, finish.granite);
      wall.box(u - 0.4, u + 0.4, 1.65, 1.79, -1.62, 0.02, 0xb3a391, finish.granite);
    }
  },
};
