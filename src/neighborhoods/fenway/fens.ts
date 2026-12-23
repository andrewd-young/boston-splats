import { memorial } from "./memorial.ts";
import { cultivars } from "../../vegetation/garden.ts";
import { basketball } from "../../terrain/pitch.ts";
import { type Point, type Site, xyz, random } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { type Batch, finish, frame } from "../../render/geometry.ts";

const stone = 0xcfc7b5,
  bronze = 0x46645b,
  ivory = 0xeee9dc;
function turned(b: Batch, [x, z]: Point, profile: Point[], color: number, material: number) {
  const count = 40;
  function vertex(i: number, [r, h]: Point) {
    const angle = (i * 2 * Math.PI) / count;
    return xyz(x + r * Math.cos(angle), h, z + r * Math.sin(angle));
  }
  for (let i = 0; i < count; i++)
    for (let j = 1; j < profile.length; j++) {
      const a = profile[j - 1],
        c = profile[j];
      b.quad(vertex(i, a), vertex(i + 1, a), vertex(i + 1, c), vertex(i, c), color, material);
    }
}

const bell: Landmark = {
  id: "temple-bell",
  name: "Japanese Temple Bell",
  anchor: [386, -1679],
  support(x, z) {
    if (Math.abs(x - 386) < 1.18 && Math.abs(z + 1679) < 1.18) return null;
  },
  asset(b) {
    const { box } = frame(b, bell.anchor, [387, -1679]);
    for (const [r, y, h] of [
      [1.18, -0.1, 0.18],
      [1, 0.18, 0.32],
      [0.88, 0.32, 0.93],
      [0.96, 0.93, 1.04],
    ])
      box(-r, r, y, h, -r, r, stone, finish.granite);
    turned(
      b,
      bell.anchor,
      [
        [0.78, 1.04],
        [0.78, 1.13],
        [0.7, 1.18],
        [0.63, 1.54],
        [0.62, 1.58],
        [0.66, 1.59],
        [0.66, 1.64],
        [0.62, 1.65],
        [0.58, 2.45],
        [0.55, 2.58],
        [0.41, 2.7],
        [0.15, 2.74],
        [0, 2.74],
      ],
      bronze,
      finish.metal,
    );
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        x = 0.59 * Math.cos(a),
        z = 0.59 * Math.sin(a);
      for (let y = 2.04; y < 2.46; y += 0.13)
        box(x - 0.037, x + 0.037, y, y + 0.07, z - 0.037, z + 0.037, 0x648077, finish.metal);
    }
    for (const x of [-0.12, 0.12])
      box(x - 0.05, x + 0.05, 2.72, 2.96, -0.065, 0.065, bronze, finish.metal);
    box(-0.16, 0.16, 2.94, 3.02, -0.06, 0.06, bronze, finish.metal);
  },
};

const fountain: Point = [289, -1709];
const axis = (u: number, d: number): Point => [289 + u - 0.05 * d, -1709 - 0.05 * u - d];
const beds: Site[] = [];
function plant([x, z]: Point, kind = "rose", radius = 1.5, level = 0) {
  const rand = random("bed:" + x + "," + z);
  const group = random("drift:" + Math.floor(x / 4) + "," + Math.floor(z / 4));
  const variant = Math.floor((rand() < 0.14 ? rand : group)() * cultivars.length);
  beds.push({
    kind,
    x: x + (rand() - 0.5) * 0.26,
    z: z + (rand() - 0.5) * 0.25,
    angle: rand() * Math.PI * 2,
    radius: radius * (0.76 + rand() * 0.44),
    level,
    garden: true,
    variant,
  });
}
for (const side of [-1, 1]) {
  for (let u = 22; u < 49; u += 0.69) {
    for (const d of [2.3, 3, 4.2, 5])
      plant(axis(u, d * side), "rose", 1.25 + 0.23 * Math.sin(u * 5 + d), 0.1);
    plant(axis(u, 10 * side), "shrub", 2);
  }
}
for (let i = 0; i < 100; i++) {
  const a = (i * Math.PI) / 50;
  if (Math.abs(Math.sin(a * 2)) < 0.38) continue;
  for (const r of [6.4, 7.1, 8, 12.9, 17.2]) plant(axis(r * Math.cos(a), r * Math.sin(a)));
}

const roses: Landmark = {
  id: "kelleher",
  name: "James P. Kelleher Rose Garden",
  anchor: fountain,
  sites: beds,
  support(x, z) {
    if (Math.hypot(x - 289, z + 1709) < 3.15) return null;
    const d = Math.abs(z + 1709 + 0.05 * (x - 289));
    if (x > 309 && x < 339 && d > 1.88 && d < 5.65) return null;
  },
  asset(b) {
    turned(
      b,
      fountain,
      [
        [3.1, -0.08],
        [3.1, 0.34],
        [3.17, 0.36],
        [3.17, 0.46],
        [2.83, 0.46],
        [2.83, 0.29],
      ],
      stone,
      finish.granite,
    );
    turned(
      b,
      fountain,
      [
        [2.85, 0.3],
        [0, 0.3],
      ],
      0x699c99,
      finish.pool,
    );
    turned(
      b,
      fountain,
      [
        [0.63, 0.3],
        [0.57, 0.5],
        [0.29, 0.64],
        [0.21, 1.19],
        [0.8, 1.36],
        [0.88, 1.53],
        [0.88, 1.59],
        [0.2, 1.55],
        [0.12, 1.95],
        [0, 2.02],
      ],
      stone,
      finish.stone,
    );
    const { box, at } = frame(b, fountain, axis(1, 0));
    for (const side of [-1, 1]) {
      const d = side * 3.75;
      box(21, 49, 0.01, 0.1, d - 1.93, d + 1.93, 0x584231);
      for (const edge of [d - 1.93, d + 1.93])
        box(21, 49, 0, 0.16, edge - 0.07, edge + 0.07, stone, finish.granite);
    }
    // Two ribs per arbor, joined by transverse slats over the central walk.
    for (const u of [19, 27, 35, 43, 51, 56]) {
      for (const offset of [-0.52, 0.52]) {
        const x = u + offset;
        for (const d of [-1.66, 1.66]) {
          box(x - 0.095, x + 0.095, -0.06, 2.36, d - 0.095, d + 0.095, ivory, finish.wood);
          box(x - 0.16, x + 0.16, 0, 0.42, d - 0.16, d + 0.16, stone, finish.granite);
          box(x - 0.16, x + 0.16, 2.22, 2.36, d - 0.16, d + 0.16, ivory);
        }
        const rib = (i: number, r: number, t: number) =>
          at(
            x + t,
            2.32 + 0.52 * r * Math.sin((i * Math.PI) / 20),
            1.66 * r * Math.cos((i * Math.PI) / 20),
          );
        for (let i = 0; i < 20; i++) {
          for (const t of [-0.065, 0.065])
            b.quad(rib(i, 1, t), rib(i + 1, 1, t), rib(i + 1, 1.14, t), rib(i, 1.14, t), ivory);
          for (const r of [1, 1.14])
            b.quad(
              rib(i, r, -0.065),
              rib(i, r, 0.065),
              rib(i + 1, r, 0.065),
              rib(i + 1, r, -0.065),
              ivory,
            );
        }
      }
      for (let i = -6; i <= 6; i++) {
        const d = i * 0.28,
          h = 2.32 + 0.58 * Math.sqrt(1 - (d / 1.9) ** 2);
        box(u - 0.87, u + 0.87, h, h + 0.084, d - 0.048, d + 0.048, ivory, finish.wood);
      }
    }
  },
};

const courts: Landmark = {
  id: "fens-courts",
  name: "Park Drive basketball courts",
  anchor: [311.2, -1851.5],
  asset(batch) {
    for (const side of [-1, 1]) {
      const x = 311.2 + side * 16.4,
        z = -1851.5 + side * 1.72;
      basketball(batch, [x, z], [x + 1, z + 0.105]);
    }
  },
};
export const fensLandmarks = [roses, bell, memorial, courts];
