import { panelUV } from "../../render/signs.ts";
import { random, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

const timber = 0x493128,
  trim = 0xd0bda3,
  slate = 0x46494d;
function lodge(id: string, name: string, anchor: Point, visitor = false): Landmark {
  const duck = id === "87484522";
  return {
    id: "lodge-" + id,
    name,
    anchor,
    replace: ["Fens" + id],
    walkways: visitor
      ? [
          [
            [
              [410, -1537],
              [413, -1534.9],
              [410, -1530.6],
              [407, -1532.7],
            ],
          ],
        ]
      : undefined,
    viewDistance: 320,
    asset(batch, { lots }) {
      const { ring } = lots[0];
      const rand = random(id);
      const h = duck ? 3.05 : 3.68;
      const stones = duck
        ? [0x92887a, 0x756e68, 0xb1a290, 0x726763]
        : [0xb98763, 0x997661, 0xa69179, 0xccaa87, 0x96644c, 0xb9a498];
      // Opposite long walls share a ridge. Each hip meets the same overhanging eave.
      const [a, b, c] = ring;
      const first = Math.hypot(a[0] - b[0], a[1] - b[1]),
        second = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const along = first > second ? frame(batch, a, b) : frame(batch, b, c);
      const half = Math.min(first, second) / 2;
      const ridge = (u: number) => along.at(u, h + half * (duck ? 0.56 : 0.44), -half);
      const ends = [ridge(half * 0.85), ridge(along.length - half * 0.85)];
      const eaves = ring.map(([x, z], i) => {
        const next = ring[(i + 1) % 4],
          prev = ring[(i + 3) % 4];
        const wall = frame(batch, [x, z], next);
        const d = frame(batch, [x, z], prev).length;
        const { box, length: w } = wall;
        const long = w > d;
        const front = long && visitor && i === 0;
        box(0, w, -0.24, h, -0.2, 0, 0x784e3d, finish.stone);
        box(-0.04, w + 0.04, -0.16, 0.44, -0.14, 0.1, 0x82796e, finish.granite);
        let y = 0.44;
        while (y < h - 0.01) {
          const top = Math.min(h, y + 0.24 + rand() * 0.22);
          let l = 0;
          while (l < w - 0.01) {
            let r = Math.min(w, l + 0.37 + rand() * 0.87);
            if (w - r < 0.28) r = w;
            box(
              l + 0.009,
              r - 0.009,
              y + 0.01,
              top - 0.008,
              -0.015,
              0.036 + 0.045 * rand(),
              stones[Math.floor(rand() * stones.length)],
              finish.granite,
            );
            l = r;
          }
          y = top;
        }
        const count = long ? (duck ? 3 : 5) : 1;
        for (let j = 0; j < count; j++) {
          const u = w * (0.5 + (j - (count - 1) / 2) * 0.16);
          const door = front && j === 2;
          const bottom = door ? 0.02 : duck ? 1.12 : visitor ? 1.21 : 2.08;
          const r = door ? 0.93 : long ? 0.87 : 1.7;
          box(u - r - 0.16, u + r + 0.16, bottom - 0.1, h - 0.59, 0.08, 0.17, trim, finish.granite);
          box(u - r, u + r, bottom, h - 0.72, 0.17, 0.19, door ? 0x345043 : 0x223238, finish.metal);
          for (const k of [-1, 0, 1])
            box(
              u + r * k - 0.047,
              u + r * k + 0.047,
              bottom,
              h - 0.66,
              0.19,
              0.24,
              timber,
              finish.wood,
            );
          for (const v of [bottom, h - 0.73, h - 1.1])
            box(u - r, u + r, v, v + 0.065, 0.19, 0.24, timber, finish.wood);
          if (door) {
            wall.face(u - 1.06, u + 1.06, h - 0.71, h - 0.44, 0.251, 0xffffff, 14);
            panelUV(batch, 32);
          }
          if (door)
            for (const k of [-1, 1])
              box(
                u + k * 0.13 - 0.02,
                u + k * 0.13 + 0.02,
                1,
                1.37,
                0.24,
                0.3,
                0xd2ab62,
                finish.metal,
              );
          box(u - r - 0.2, u + r + 0.2, h - 0.69, h - 0.46, 0, 0.24, trim, finish.granite);
        }
        box(-0.14, w + 0.14, h - 0.39, h - 0.14, -0.12, 0.18, timber, finish.wood);
        const n = Math.ceil(w / 0.63);
        for (let j = 0; j < n; j++) {
          const u = ((j + 0.5) * w) / n;
          box(u - 0.085, u + 0.085, h - 0.18, h + 0.04, -0.16, 0.81, timber, finish.wood);
        }
        box(-0.83, w + 0.83, h - 0.12, h + 0.07, 0.77, 0.83, 0x302726, finish.wood);
        return wall.at(-0.83, h + 0.07, 0.83);
      });
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const near = (p: number[]) =>
          Math.hypot(p[0] - ends[0][0], p[2] - ends[0][2]) <
          Math.hypot(p[0] - ends[1][0], p[2] - ends[1][2])
            ? ends[0]
            : ends[1];
        batch.quad(eaves[i], eaves[j], near(eaves[j]), near(eaves[i]), slate, finish.shingle);
      }
      along.box(
        half * 0.85,
        along.length - half * 0.85,
        h + half * (duck ? 0.56 : 0.44) - 0.05,
        h + half * (duck ? 0.56 : 0.44) + 0.1,
        -half - 0.11,
        -half + 0.11,
        0x47655a,
        finish.metal,
      );
    },
  };
}
export const gatehouses = [
  lodge("29619230", "Shattuck Visitor Center", [404, -1539], true),
  lodge("29650820", "Fens Gatehouse No. 1", [412, -1566]),
  lodge("87484522", "Agassiz Road Duck House", [180, -1520]),
];
