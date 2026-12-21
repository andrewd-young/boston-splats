import type { Batch } from "./geometry.ts";
import { frame, finish } from "./geometry.ts";
import { seed, type Site } from "./geography.ts";
// Inferred parked cars follow the compiler's curb anchors along map z.
export function parkedCar(batch: Batch, { x, z }: Site) {
  const n = seed(x + "," + z);
  const paint = [0x26384b, 0x535760, 0x1c2229, 0xb0aba2, 0x612e28, 0x38474a][n % 6];
  const { at, box } = frame(batch, [x, z - 2.23], [x, z + 2.23]);
  const glass = 0x1b2b36,
    black = 0x191919,
    road = -0.14;
  const roof = 1.29 + (n % 3) * 0.09;
  box(0.08, 4.38, 0.056, 0.17, -0.865, 0.865, black);
  box(0.04, 4.42, 0.14, 0.59, -0.87, 0.87, paint);
  box(0.069, 4.39, 0.59, 0.63, -0.857, 0.857, paint);
  box(0.46, 3.95, 0.71, 0.755, -0.846, 0.846, black);
  box(0.13, 4.34, 0.61, 0.73, -0.84, 0.84, paint);
  box(1.24, 3.12, roof - 0.055, roof, -0.69, 0.69, paint);
  const p = (u: number, y: number, s: number) =>
    at(u, y, s * (0.84 - (0.15 * (y - 0.73)) / (roof - 0.73)));
  for (const s of [-1, 1]) {
    const edge = (
      a: number,
      b: number,
      y: number,
      h: number,
      d: number,
      w: number,
      color: number,
    ) => box(a, b, y, h, Math.min(s * d, s * w), Math.max(s * d, s * w), color);
    edge(1.25, 3.07, 0.215, 0.24, 0.866, 0.882, black);
    edge(2, 2.013, 0.14, 0.71, 0.835, 0.875, black);
    for (const u of [1.18, 2.25]) edge(u, u + 0.2, 0.548, 0.572, 0.869, 0.896, 0xadada7);
    edge(3.13, 3.31, 0.774, 0.82, 0.78, 0.96, black);
    edge(3.05, 3.27, 0.79, 0.91, 0.93, 1.072, paint);
    const face = (l: number, r: number, a: number, b: number, color: number) => {
      batch.quad(
        p(l, 0.73, s),
        p(r, 0.73, s),
        p(b, roof - 0.045, s),
        p(a, roof - 0.045, s),
        color,
        finish.glass,
      );
    };
    face(0.48, 2, 1.24, 2, glass);
    face(2.1, 3.93, 2.1, 3.12, glass);
    face(2, 2.1, 2, 2.1, black);
    for (const u of [0.04, 4.42]) {
      const end = frame(batch, [x - 0.87, z - 2.23 + u], [x + 0.87, z - 2.23 + u]);
      const l = s < 0 ? 0.04 : 1.23;
      end.box(l, l + 0.47, 0.44, 0.59, -0.022, 0.022, u < 1 ? 0x98251c : 0xece1bf);
      if (s === 1) {
        end.box(0.03, 1.71, 0.156, 0.215, -0.037, 0.037, black);
        end.box(0.67, 1.07, 0.26, 0.4, -0.025, 0.025, 0xebe6d8);
        if (u > 1) end.box(0.56, 1.18, 0.423, 0.537, -0.028, 0.028, black);
      }
    }
    for (const u of [0.82, 3.59]) {
      for (const [radius, d, tint] of [
        [0.33, 0.918, black],
        [0.208, 0.925, 0x858687],
        [0.18, 0.928, 0x282932],
        [0.072, 0.932, 0xa4a6a7],
      ]) {
        const wheel = (i: number, depth: number) =>
          at(
            u + radius * Math.cos((i * Math.PI) / 8),
            road + 0.33 + radius * Math.sin((i * Math.PI) / 8),
            s * depth,
          );
        for (let i = 0; i < 16; i++) {
          batch.quad(
            wheel(i, d),
            wheel(i + 1, d),
            at(u, road + 0.33, s * d),
            at(u, road + 0.33, s * d),
            radius === 0.18 && i % 2 === 0 ? 0xb2b3b4 : tint,
          );
          batch.quad(wheel(i, d), wheel(i + 1, d), wheel(i + 1, 0.69), wheel(i, 0.69), tint);
        }
      }
    }
  }
  for (const [u, v] of [
    [0.48, 1.24],
    [3.93, 3.12],
  ])
    batch.quad(
      p(u, 0.73, -1),
      p(u, 0.73, 1),
      p(v, roof - 0.045, 1),
      p(v, roof - 0.045, -1),
      glass,
      finish.glass,
    );
}
