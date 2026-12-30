import { cultivars } from "../../vegetation/garden.ts";
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };
import { chairs, parasol } from "../../buildings/patio.ts";
import { xyz, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

const { identity, origin, end, width, tables, shades } = landmarks.parklet;
const a = origin as Point,
  b = end as Point;
const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
  half = width / 2;
const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]),
  dx = Math.cos(yaw),
  dz = Math.sin(yaw);
const center = (u: number): Point => [a[0] + dx * u, a[1] + dz * u];
const anchor = center(length / 2);
const planters = [0.25, length / 2, length - 0.25];
const iron = 0x292b2b;

export const parklet: Landmark = {
  ...identity,
  anchor,
  supportBounds: [a, b].flatMap(([x, z]) =>
    [-half, half].map((d): Point => [x + dz * d, z - dx * d]),
  ),
  support(x, z) {
    const u = (x - a[0]) * dx + (z - a[1]) * dz;
    const d = (x - a[0]) * dz - (z - a[1]) * dx;
    if (u >= 0 && u <= length && Math.abs(d) <= half) return null;
  },
  asset(batch) {
    const f = frame(batch, a, b);
    const { box } = f;
    box(0, length, -0.16, 0, -half, half, 0x826c55, finish.wood);
    for (let i = 0; i < 8; i++) {
      const l = (i * length) / 8,
        r = ((i + 1) * length) / 8 - 0.035;
      box(l, r, 0, 0.28, -half, 0.37 - half, iron, finish.concrete);
      box(l, r, 0.28, 0.77, -half + 0.05, 0.26 - half, iron, finish.concrete);
      box(l + 0.04, l + 0.18, 0.52, 0.66, -half + 0.04, -half + 0.05, 0xf9cf77, finish.enamel);
    }
    for (const x of planters) {
      box(x - 0.24, x + 0.24, 0, 0.77, 0.29 - half, half, 0x80593c, finish.wood);
      box(x - 0.26, x + 0.26, 0.72, 0.79, 0.26 - half, half + 0.02, 0x613f30, finish.wood);
      box(x - 0.21, x + 0.21, 0.79, 0.8, 0.32 - half, half - 0.04, 0x36251c, finish.soil);
    }
    tables.forEach((u, i) =>
      parasol(batch, f, u, 0, 0, i === 1 ? 0 : 1.13, Number.parseInt(shades[i].slice(1), 16), true),
    );
  },
  parts: [
    {
      anchor,
      reach: length / 2,
      near(models) {
        for (const u of planters) {
          const [x, z] = center(u);
          for (let i = 0; i < 5; i++) {
            const d = 0.48 - half + i * 0.34;
            models.place(
              cultivars[i % 2 ? 3 : 0],
              xyz(x + dz * d, 0.8, z - dx * d),
              yaw + i,
              0xffffff,
              [0.66, 0.88, 0.66],
            );
          }
        }
        for (const u of tables) {
          const [x, z] = center(u);
          models.place(chairs.metal[1], xyz(x, 0, z), yaw);
        }
      },
      far(batch) {
        const { box } = frame(batch, a, b);
        for (const u of tables) box(u - 0.4, u + 0.4, 0, 0.76, -0.53, 0.53, 0x756451, finish.wood);
      },
    },
  ],
};
