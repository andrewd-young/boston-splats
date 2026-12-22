import { frame, finish, type Batch } from "../../../render/geometry.ts";
import { xyz } from "../../../generation/geography.ts";
import type { LandmarkSite } from "../../../generation/neighborhood.ts";
import { arch, hip, shell, type Face } from "../../../buildings/masonry.ts";

const rock = 0x9e8676,
  sandstone = 0x754436,
  trim = 0x98624a,
  slate = 0x69514b,
  tile = 0x883d2b;
export function trinity(b: Batch, { lots }: LandmarkSite) {
  function turret(x: number, z: number, r: number, y: number, h: number, rise: number) {
    const p = (i: number, r: number, v: number) =>
      xyz(x + r * Math.cos((i * Math.PI) / 6), v, z + r * Math.sin((i * Math.PI) / 6));
    for (let i = 0; i < 12; i++) {
      function course(a: number, c: number, v: number, t: number, color: number) {
        b.quad(p(i, a, v), p(i + 1, a, v), p(i + 1, c, t), p(i, c, t), color, finish.litTrim);
      }
      course(r, r, y, h, rock);
      for (let j = h - 0.4; j > y; j -= 3.5) course(r + 0.03, r + 0.03, j, j + 0.21, sandstone);
      course(r, r * 1.14, h - 0.32, h, trim);
      course(r * 1.14, 0, h, h + rise, slate);
      course(0.09, 0.045, h + rise - 0.22, h + rise + 0.62, 0xb89153);
    }
  }
  function belt(f: Face, y: number, height = 0.27) {
    f.box(-0.09, f.length + 0.09, y, y + height, 0, 0.19, sandstone, finish.litTrim);
    f.box(-0.13, f.length + 0.13, y + height, y + height + 0.11, 0, 0.25, trim);
  }
  function gable(f: Face, x: number, w: number, y: number, h: number, d: number) {
    const { at } = f;
    for (const s of [-1, 1]) {
      const a = x + s * w;
      b.quad(at(a, y, d), at(x, y, d), at(x, h, d), at(x, h, d), rock, finish.litStone, 0, w);
      b.quad(
        at(a, y, d + 0.09),
        at(x, h, d + 0.09),
        at(x, h - 0.35, d + 0.09),
        at(a, y - 0.35, d + 0.09),
        sandstone,
      );
      b.quad(at(a, y, d + 0.12), at(x, h, d + 0.12), at(x, h, d - 2), at(a, y, d - 2), slate);
    }
  }
  for (const lot of lots) {
    const { top } = lot;
    shell(b, lot, rock, (f, i) => {
      const w = f.length;
      if (top > 40) {
        for (const y of [28, 31, 36, 40.9, 41.8]) belt(f, y);
        for (let j = -2; j <= 2; j++) {
          const u = w / 2 + j * 2.62;
          arch(b, f, u, 31.6, 34.6, 0.91, sandstone, trim);
          arch(b, f, u, 36.5, 39.2, 1.04, sandstone, trim);
        }
        f.box(w / 2 - 2.43, w / 2 + 2.43, 39.9, 43.55, -2, 0.43, trim, finish.litStone);
        gable(f, w / 2, 2.64, 43.55, 47, 0.45);
        f.box(w / 2 - 2.55, w / 2 + 2.55, 43.4, 43.67, 0, 0.62, sandstone);
        const [ax, , az] = f.at(0, 0, 0.43),
          [bx, , bz] = f.at(w, 0, 0.43);
        const dormer = frame(b, [ax, -az], [bx, -bz]);
        arch(b, dormer, w / 2, 43.84, 44.22, 0.47, sandstone, trim);
        for (let j = -1; j <= 1; j++)
          arch(b, dormer, w / 2 + j * 1.22, 40.63, 42.35, 0.46, sandstone, trim);
        const [x, z] = lot.ring[i];
        turret(x, z, 1.38, 26, 42.7, 3.65);
      } else if (w > 25 && lot.ring[i][1] < 70) {
        for (const j of [-1, 0, 1]) {
          const u = w / 2 + j * 8;
          gable(f, u, j ? 3.55 : 4.54, 7.25, j ? 9.94 : 11.15, 0.48);
          f.box(u - 0.09, u + 0.09, j ? 9.7 : 10.95, j ? 10.49 : 11.9, 0, 0.56, sandstone);
          f.box(u - 0.28, u + 0.28, j ? 10.24 : 11.55, j ? 10.34 : 11.65, 0, 0.56, sandstone);
          for (const s of [-1, 1])
            for (let k = 0; k < 4; k++) {
              const q = u + s * ((j ? 3.04 : 3.76) + 0.135 * k);
              f.box(q - 0.057, q + 0.057, 0.15, 6.95, 0, 0.54 + 0.11 * k, trim, finish.litTrim);
            }
          arch(b, f, u, 0.1, j ? 3.85 : 4.15, j ? 2.23 : 2.93, sandstone, trim, true);
        }
        for (const s of [-1, 1]) {
          const x = w / 2 + s * 12.99;
          arch(b, f, x, 1.32, 4.18, 0.88, sandstone, trim);
          f.box(x - 1.25, x + 1.25, 0.97, 1.26, 0, 0.52, trim);
        }
        belt(f, 8.96);
        for (let k = 0; k < 46; k++) {
          const u = 0.34 + k * 0.63;
          f.box(u - 0.13, u + 0.13, 8.43, 8.96, 0, 0.22, sandstone);
        }
      } else if (w > 4) {
        for (const y of [1.1, 8.8, top - 1.1, top - 0.32]) belt(f, y);
        if (w > 26 && lot.ring[i][1] < 75) {
          for (let j = -2; j <= 2; j++)
            arch(b, f, w / 2 + 2.46 * j, 10.2, 15.9, 1, sandstone, trim);
          f.box(7, w - 7, 9.55, 10, 0, 0.54, trim);
          for (let k = -3; k < 3; k++) {
            const u = w / 2 + (k + 0.5) * 2.46;
            f.box(u - 0.13, u + 0.13, 10, 15.95, 0, 0.48, trim, finish.litTrim);
            f.box(u - 0.23, u + 0.23, 15.52, 15.98, 0, 0.55, sandstone);
          }
          for (let i = 0; i < 40; i++)
            for (let j = 0; j < 4; j++)
              if ((i + j) % 2)
                f.face(
                  6 + i * 0.42,
                  6.42 + i * 0.42,
                  17.35 + j * 0.44,
                  17.79 + j * 0.44,
                  0.04,
                  sandstone,
                );
          gable(f, w / 2, 3.3, 20.5, 23.25, 0.04);
        } else {
          const n = Math.floor(w / 3.25);
          for (let j = 0; j < n; j++) {
            const u = (w * (j + 0.5)) / n;
            arch(b, f, u, 2, 5, 0.85, sandstone, trim);
            if (top > 14) arch(b, f, u, 10, top - 3, 0.98, sandstone, trim);
          }
        }
      }
    });
  }
  hip(b, -0.6, 100.2, 9.3, 9.3, 42.3, 58.6, tile);
  hip(b, -0.6, 91, 12.35, 17.8, 20.5, 27.4, slate);
  hip(b, -0.6, 103, 19, 12.2, 20.5, 27.4, slate);
  hip(b, -33, 125, 8.8, 10.4, 16.2, 22, slate);
  const west = frame(b, [0, 73.3], [1, 73.3]);
  for (const x of [-12, 10.8]) {
    west.box(x - 3.23, x + 3.23, 8, 23, -7, 0.4, rock, finish.litStone);
    for (const y of [12, 18.9, 22.6])
      west.box(x - 3.46, x + 3.46, y, y + 0.4, -7.2, 0.72, sandstone);
    const front = frame(b, [x, 72.9], [x + 1, 72.9]);
    for (const s of [-1, 1]) {
      arch(b, front, s * 1.14, 13, 16.25, 0.82, sandstone, trim);
      for (const z of [73, 79.7]) turret(x + s * 2.91, z, 0.54, 18.8, 23.15, 1.62);
    }
    for (let j = -2; j <= 2; j++) arch(b, front, j * 1.02, 19.42, 21.82, 0.405, sandstone, trim);
    hip(b, x, 76.4, 3.57, 3.7, 23, 31, slate);
    turret(x, 76.4, 0.1, 30.65, 31.7, 0.36);
  }
  west.box(-0.74, -0.46, 58, 61, -27, -26.68, 0xd0a46b);
  west.box(-1.67, 0.47, 59.74, 60, -27, -26.68, 0xd0a46b);
}
