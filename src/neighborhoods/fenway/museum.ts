import { shell } from "../../buildings/masonry.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

// Midpoint and axis of the projecting Huntington entrance on the mapped roof.
const x0 = 621.84,
  z0 = -1741.435,
  angle = 0.132;
const dx = -Math.sin(angle),
  dz = Math.cos(angle);
const stone = 0xd4cab9,
  trim = 0xe3d9ca,
  bronze = 0x413c32;
const columns = [-5.1, -1.7, 1.7, 5.1];
const steps = 7,
  tread = 0.42,
  rise = 0.15,
  landing = 2.02;
export const museum: Landmark = {
  id: "mfa",
  name: "Museum of Fine Arts",
  anchor: [x0, z0],
  replace: ["NR63938"],
  viewDistance: 550,
  support(x, z) {
    const u = (x - x0) * dx + (z - z0) * dz,
      d = (x - x0) * dz - (z - z0) * dx;
    if (Math.abs(u) > 7.8 || d < -0.1 || d > landing + steps * tread) return;
    if (d < landing) return null;
    return (steps - Math.floor((d - landing) / tread)) * rise;
  },
  asset(b, { lots }) {
    for (const lot of lots)
      shell(b, lot, stone, (wall, i) => {
        const w = wall.length,
          [x, z] = lot.ring[i];
        for (const [y, h, r] of [
          [0.1, 0.68, 0.22],
          [5.7, 0.32, 0.4],
          [6.16, 0.16, 0.26],
          [16.75, 0.23, 0.31],
          [17.6, 0.46, 0.63],
          [18.88, 0.22, 0.34],
        ])
          wall.box(-0.06, w + 0.06, y, y + h, -0.05, r, trim, finish.litTrim);
        if (w < 6 || Math.hypot(x - x0, z - z0) < 7) return;
        const count = Math.floor(w / 4.4);
        for (let j = 0; j < count; j++) {
          const u = (w * (j + 0.5)) / count;
          for (const [low, high, width] of [
            [1.1, 4.7, 0.85],
            [8, 15.1, 1.26],
          ]) {
            wall.box(
              u - width - 0.22,
              u + width + 0.22,
              low - 0.18,
              high + 0.28,
              0,
              0.18,
              trim,
              finish.litTrim,
            );
            wall.face(u - width, u + width, low, high, 0.19, 0x36332f, finish.readingRoom);
            for (const k of [-0.5, 0, 0.5])
              wall.face(u + width * k - 0.046, u + width * k + 0.046, low, high, 0.215, bronze);
            wall.box(
              u - width - 0.42,
              u + width + 0.42,
              high + 0.25,
              high + 0.52,
              0.02,
              0.49,
              trim,
              finish.litTrim,
            );
            wall.box(
              u - width - 0.3,
              u + width + 0.3,
              low - 0.28,
              low,
              0.01,
              0.36,
              stone,
              finish.litTrim,
            );
          }
        }
      });
    const { at, box, face } = frame(b, [x0, z0], [x0 + dx, z0 + dz]);
    for (let i = 0; i < steps; i++)
      box(
        -7.8,
        7.8,
        i * rise,
        (i + 1) * rise,
        -0.1,
        landing + (steps - i) * tread,
        stone,
        finish.granite,
      );
    box(-6.6, 6.6, 1.05, 6.4, -0.4, 1.65, stone, finish.litStone);
    for (const [y, h, d] of [
      [5.9, 0.22, 1.92],
      [6.35, 0.35, 2.12],
      [16.55, 0.42, 2.1],
      [16.94, 1.54, 1.97],
      [18.45, 0.48, 2.32],
    ])
      box(-6.75, 6.75, y, y + h, -0.5, d, trim, finish.litTrim);
    for (const u of [-3.4, 0, 3.4]) {
      const top = u ? 4.45 : 5.36;
      box(u - 1.31, u + 1.31, 1.05, top + 0.27, 1.6, 1.88, trim, finish.litTrim);
      face(u - 1.08, u + 1.08, 1.05, top, 1.9, 0x191a17, finish.glass);
      for (const k of [-1, 0, 1]) box(u + k - 0.055, u + k + 0.055, 1.05, top, 1.91, 1.97, bronze);
      face(u - 1.38, u + 1.38, 7.08, 16.45, 0.44, u ? 0x254955 : 0xa12034, finish.display);
      if (u) {
        // Paired exhibition banners with a simple rising sun and folded hills.
        const disk = (j: number) =>
          at(
            u + 0.88 * Math.cos((j * Math.PI) / 12),
            13.9 + 0.88 * Math.sin((j * Math.PI) / 12),
            0.48,
          );
        for (let j = 0; j < 24; j++)
          b.quad(disk(j), disk(j + 1), at(u, 13.9, 0.48), at(u, 13.9, 0.48), 0xd79754);
        for (const [i, color] of [0x7aa39a, 0x456770, 0x172739].entries()) {
          const d = 0.51 + i * 0.02,
            y = 12.7 - i * 1.52;
          b.quad(
            at(u - 1.38, 7.09, d),
            at(u + 1.38, 7.09, d),
            at(u + 1.38, y + (i % 2 ? 1.9 : 0), d),
            at(u - 1.38, y + (i % 2 ? 0 : 1.9), d),
            color,
          );
        }
      } else {
        face(-1.34, 1.34, 7.12, 16.4, 0.46, 0xffffff, 14);
        panelUV(b, 17, true);
      }
    }
    face(-6.45, 6.45, 17.16, 18.3, 1.99, 0xffffff, 14);
    panelUV(b, 16);
    for (let i = -21; i <= 21; i++)
      box(i * 0.31 - 0.085, i * 0.31 + 0.085, 18.28, 18.46, 1.97, 2.17, trim, finish.litTrim);
    for (const u of columns) {
      box(u - 0.84, u + 0.84, 6.68, 7.06, 0.5, 2.22, trim, finish.litTrim);
      box(u - 0.92, u + 0.92, 16.05, 16.55, 0.43, 2.25, trim, finish.litTrim);
      // Flutes share the static batch and cast their own narrow shadows.
      for (let k = 0; k < 48; k++) {
        const p = (j: number, y: number) => {
          const a = (j * Math.PI) / 24,
            r = (j % 2 ? 0.61 : 0.68) * (y > 10 ? 0.86 : 1);
          return at(u + r * Math.cos(a), y, 1.36 + r * Math.sin(a));
        };
        b.quad(p(k, 7.05), p(k + 1, 7.05), p(k + 1, 16.06), p(k, 16.06), trim, finish.litTrim);
      }
      for (const sign of [-1, 1]) {
        const scroll = (i: number) =>
          at(
            u + sign * 0.62 + 0.31 * Math.cos((i * Math.PI) / 6),
            16 + 0.31 * Math.sin((i * Math.PI) / 6),
            2.27,
          );
        for (let j = 0; j < 12; j++)
          b.quad(
            scroll(j),
            scroll(j + 1),
            at(u + sign * 0.62, 16, 2.37),
            at(u + sign * 0.62, 16, 2.37),
            stone,
          );
      }
    }
    for (const side of [-1, 1]) {
      const edge = 6.85 * side;
      b.quad(
        at(0, 18.9, 1.91),
        at(edge, 18.9, 1.91),
        at(0, 21.24, 1.91),
        at(0, 21.24, 1.91),
        stone,
        finish.litStone,
      );
      b.quad(
        at(0, 21.24, 2.32),
        at(edge, 18.9, 2.32),
        at(edge, 19.24, 2.32),
        at(0, 21.58, 2.32),
        trim,
        finish.litTrim,
      );
      b.quad(
        at(0, 21.58, 2.32),
        at(edge, 19.24, 2.32),
        at(edge, 19.24, -5),
        at(0, 21.58, -5),
        0x858074,
      );
    }
  },
};
