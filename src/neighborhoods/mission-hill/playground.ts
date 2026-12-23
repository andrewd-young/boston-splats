import type { Point, Site } from "../../generation/geography.ts";
import type { Landmark, Section } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

// Metres across the Smith frontage and uphill toward Tremont.
const origin: Point = [1018, -2357];
const at = (u: number, d: number): Point => [
  origin[0] + (u + d) * Math.SQRT1_2,
  origin[1] + (u - d) * Math.SQRT1_2,
];
export const outfield: Section = {
  id: "smith-ballfield",
  parkTrees: false,
  lawnCare: 0.96,
  area: [[[at(3, 3), at(69, 3), at(68, 45), at(56, 70), at(3, 70), at(3, 3)]]],
};
const sites: Site[] = [];
for (const u of [12, 17, 33, 38, 44]) {
  const [x, z] = at(u, 93);
  sites.push({ kind: "bench", variant: 1, level: 0, x, z, angle: (-3 * Math.PI) / 4, radius: 0 });
}
for (const [u, d] of [
  [4, 88],
  [4, 97],
  [7, 116],
  [14, 128],
  [31, 125],
  [46, 124],
  [54, 83],
  [59, 64],
  [65, 49],
]) {
  const [x, z] = at(u, d);
  sites.push({ kind: "tree", x, z, radius: 2.15, lawn: true, habit: "oval", trunkRadius: 0.13 });
}
const towers = [16, 34];
export const playground: Landmark = {
  id: "mission-hill-playground",
  name: "Mission Hill Playground",
  anchor: at(25, 106),
  sites,
  support(x, z) {
    const u = (x - origin[0] + (z - origin[1])) * Math.SQRT1_2,
      d = (x - origin[0] - (z - origin[1])) * Math.SQRT1_2;
    if (d < 101 || d > 111) return;
    for (const t of towers)
      if (Math.abs(u - t) < 1.1 && (d > 108.6 || Math.abs(u - t) < 0.57)) return null;
  },
  asset(batch) {
    const f = frame(batch, at(0, 0), at(1, 0));
    const iron = 0x22313c,
      blue = 0x287eae;
    function pad(u: number, d: number, r: number, y: number, color: number) {
      batch.cap(
        [
          Array.from({ length: 40 }, (_, i) =>
            at(u + r * Math.cos((i * Math.PI) / 20), d + r * Math.sin((i * Math.PI) / 20)),
          ),
        ],
        y,
        color,
        finish.coloredAsphalt,
      );
    }
    for (const u of towers) {
      pad(u, 106, 8.9, 0.012, 0x2a657a);
      pad(u, 106, 6.5, 0.017, 0x4b99b3);
      pad(u, 106, 4.1, 0.022, 0x316c99);
      f.box(u - 1, u + 1, 2.12, 2.3, 109, 111, blue, finish.metal);
      for (const side of [-1, 1]) {
        const x = u + side * 0.93;
        for (const d of [109.08, 110.92])
          f.box(x - 0.06, x + 0.06, 0, 4.28, d - 0.06, d + 0.06, iron, finish.metal);
        f.box(x - 0.035, x + 0.035, 3.25, 3.33, 109, 111, blue, finish.metal);
        for (let i = 1; i < 14; i++)
          f.box(
            x - 0.02,
            x + 0.02,
            2.3,
            3.25,
            109 + i / 7 - 0.02,
            109 + i / 7 + 0.02,
            iron,
            finish.metal,
          );
      }
      for (let i = 0; i < 9; i++)
        f.box(
          u - 0.86,
          u + 0.86,
          0.22 + i * 0.24,
          0.3 + i * 0.24,
          110.94,
          111.04,
          blue,
          finish.metal,
        );
      // Shallow hipped canopy and a curved stainless tube with a level exit.
      for (let i = 0; i < 4; i++) {
        const roof = (j: number, r: number, h: number) =>
          f.at(
            u + r * Math.sign(Math.cos(((j + 0.5) * Math.PI) / 2)),
            h,
            110 + r * Math.sign(Math.sin(((j + 0.5) * Math.PI) / 2)),
          );
        batch.quad(
          roof(i, 1.3, 4.2),
          roof(i + 1, 1.3, 4.2),
          roof(i + 1, 0.18, 4.97),
          roof(i, 0.18, 4.97),
          iron,
          finish.metal,
        );
      }
      f.box(u - 0.19, u + 0.19, 4.94, 5, 109.81, 110.19, iron, finish.metal);
      const tube = (i: number, j: number) => {
        const t = i / 16,
          a = (j * Math.PI) / 8;
        return f.at(
          u + 0.48 * Math.cos(a),
          0.78 + 2 * (1 - t * t * (3 - 2 * t)) + 0.48 * Math.sin(a),
          109 - 7.6 * t,
        );
      };
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 16; j++)
          batch.quad(
            tube(i, j),
            tube(i + 1, j),
            tube(i + 1, j + 1),
            tube(i, j + 1),
            i === 1 || i === 12 ? blue : 0xb8baba,
            finish.metal,
          );
      for (const d of [102, 105])
        f.box(
          u - 0.065,
          u + 0.065,
          0,
          d === 102 ? 0.42 : 1.4,
          d - 0.065,
          d + 0.065,
          iron,
          finish.metal,
        );
    }
  },
};
