import { climbers } from "../vegetation/garden.ts";
import type { Instances } from "../render/model.ts";
import { blade, panelUV } from "../render/signs.ts";
import { frame, finish, type Batch } from "../render/geometry.ts";
import { grade, random, type Site } from "../generation/geography.ts";
const iron = 0x27332f;
export function furniture(
  batch: Batch,
  { kind, x, z, angle = 0, labels, radius, banner }: Site,
  waterLevel?: number,
  models?: Instances,
) {
  const { box, at } = frame(batch, [x, z], [x + Math.sin(angle), z + Math.cos(angle)]);
  const rand = random(kind + x + "," + z);
  function post(u: number, d: number, b: number, t: number, r: number, color = iron, top = r) {
    const p = (i: number, h: number, w: number) =>
      at(u + w * Math.cos((i * Math.PI) / 5), h, d + w * Math.sin((i * Math.PI) / 5));
    for (let i = 0; i < 10; i++) {
      batch.quad(p(i, b, r), p(i + 1, b, r), p(i + 1, t, top), p(i, t, top), color, finish.metal);
      batch.quad(p(i, t, top), p(i + 1, t, top), at(u, t, d), at(u, t, d), color);
    }
  }
  if (banner !== undefined) {
    for (const y of [2.42, 3.89]) box(-0.46, 0.46, y, y + 0.035, -0.025, 0.025, iron, finish.metal);
    for (const s of [-1, 1]) {
      const point = (u: number, y: number) => at(u * s, y, s * 0.088);
      batch.quad(
        point(-0.41, 2.44),
        point(0.41, 2.44),
        point(0.41, 3.89),
        point(-0.41, 3.89),
        0xffffff,
        14,
      );
      panelUV(batch, banner, false, true);
    }
  }
  if (kind === "stall") {
    // Car angles use world Z. The stall shares the car's grade and heading.
    const bay = frame(batch, [x, z], [x + Math.sin(angle), z - Math.cos(angle)]);
    for (const d of [-1.38, 1.38]) {
      for (let i = 0; i < 10; i++) {
        const u = -2.5 + i * 0.5;
        bayFrame(u, d);
      }
    }
    function bayFrame(u: number, d: number) {
      batch.quad(
        bay.at(u, 0.014, d - 0.04),
        bay.at(u, 0.014, d + 0.04),
        bay.at(u + 0.5, 0.014, d + 0.04),
        bay.at(u + 0.5, 0.014, d - 0.04),
        0xdad5bf,
        finish.paint,
      );
    }
    bay.box(1.8, 1.96, 0, 0.105, -0.82, 0.82, 0xaba394, finish.concrete);
  } else if (kind === "carts") {
    for (const u of [-0.36, 0.36]) {
      const color = u < 0 ? 0x354047 : 0x245385;
      box(u - 0.27, u + 0.27, 0.095, 0.94, -0.3, 0.3, color);
      box(u - 0.31, u + 0.31, 0.92, 1.01, -0.34, 0.35, color);
      box(u - 0.23, u + 0.23, 1, 1.04, -0.32, -0.275, iron);
      box(u - 0.115, u + 0.115, 0.65, 0.76, 0.3, 0.305, 0xc9ccc2);
      for (const s of [-1, 1]) {
        const a = u + s * 0.24;
        box(a - 0.04, a + 0.04, 0, 0.19, -0.36, -0.17, 0x262524);
        box(a - 0.016, a + 0.016, 0.15, 0.9, 0.3, 0.324, color);
      }
    }
  } else if (kind === "yardFence") {
    const n = Math.ceil(radius / 2.3);
    for (let i = 0; i <= n; i++) {
      const u = (i * radius) / n;
      box(u - 0.045, u + 0.045, -0.13, 1.53, -0.045, 0.045, 0x655746, finish.timber);
    }
    for (const y of [0.23, 1.24]) box(0, radius, y, y + 0.08, -0.05, 0.01, 0x726454, finish.timber);
    const boards = Math.ceil(radius / 0.153);
    for (let i = 0; i < boards; i++) {
      const u = (i * radius) / boards,
        v = ((i + 1) * radius) / boards - 0.011;
      const wood = [0x9d896f, 0x92806a, 0x887761, 0x8f7860][Math.floor(rand() * 4)];
      const top = 1.45 + rand() * 0.036;
      for (const d of [0.01, 0.048])
        batch.quad(
          at(u, -0.048, d),
          at(v, -0.048, d),
          at(v, top, d),
          at(u, top, d),
          wood,
          finish.timber,
        );
      batch.quad(
        at(u, top, 0.01),
        at(u, top, 0.048),
        at(v, top, 0.048),
        at(v, top, 0.01),
        wood,
        finish.timber,
      );
    }
  } else if (kind === "lotWall") {
    // Roughly coursed stone with an uneven row of upright coping stones.
    box(0, radius, -0.3, 0.72, -0.2, 0.2, 0x8b8479, finish.stone);
    for (let u = 0; u < radius - 0.05;) {
      const v = Math.min(radius, u + 0.16 + rand() * 0.22);
      const tint = [0x9a9488, 0x857e74, 0xa39b8c][Math.floor(rand() * 3)];
      box(u, v - 0.012, 0.7, 0.8 + rand() * 0.13, -0.17, 0.17, tint, finish.stone);
      u = v;
    }
  } else if (kind === "lotPier") {
    box(-0.29, 0.29, -0.3, 1.06, -0.29, 0.29, 0x7f786e, finish.stone);
    box(-0.35, 0.35, 1.06, 1.18, -0.35, 0.35, 0xa89a86, finish.granite);
  } else if (kind === "pedestrianSignal") {
    post(0, 0, 0, 2.79, 0.065);
    post(0, 0, 0, 0.24, 0.13, iron, 0.092);
    box(0.068, 0.28, 2.38, 2.46, -0.041, 0.041, iron, finish.metal);
    box(0.2, 0.384, 2.19, 2.61, -0.2, 0.2, iron, finish.metal);
    box(0.38, 0.55, 2.605, 2.637, -0.21, 0.21, iron, finish.metal);
    for (const d of [-0.19, 0.19])
      box(0.38, 0.51, 2.2, 2.61, d - 0.014, d + 0.014, iron, finish.metal);
    box(0.38, 0.391, 2.31, 2.421, -0.068, 0.068, 0xff7623, finish.illuminated);
    for (let j = 0; j < 4; j++)
      box(
        0.38,
        0.391,
        2.42,
        2.53 - 0.024 * Math.abs(j - 1),
        j * 0.035 - 0.068,
        j * 0.035 - 0.043,
        0xff7623,
        finish.illuminated,
      );
    box(0.38, 0.391, 2.35, 2.44, 0.065, 0.093, 0xff7623, finish.illuminated);
  } else if (kind === "signal") {
    post(0, 0, 0, 6.48, 0.135, iron, 0.084);
    post(0, 0, 0, 0.48, 0.22, iron, 0.16);
    box(0, 8.4, 5.97, 6.12, -0.075, 0.075, iron, finish.metal);
    for (const u of [3.05, 7.86]) {
      box(u - 0.036, u + 0.036, 5.05, 6.12, -0.22, 0, iron, finish.metal);
      box(u - 0.22, u + 0.22, 4.77, 5.93, -0.33, -0.12, 0x1c2323, finish.metal);
      for (let i = 0; i < 3; i++) {
        const h = 4.98 + i * 0.36;
        box(u - 0.17, u + 0.17, h + 0.125, h + 0.151, -0.55, -0.32, iron, finish.metal);
        const lens = (a: number) => at(u + 0.134 * Math.cos(a), h + 0.134 * Math.sin(a), -0.335);
        for (let j = 0; j < 10; j++)
          batch.quad(
            lens((j * Math.PI) / 5),
            lens(((j + 1) * Math.PI) / 5),
            at(u, h, -0.335),
            at(u, h, -0.335),
            i === 0 ? 0x24c784 : 0x2b2221,
            i === 0 ? finish.illuminated : finish.lens,
          );
      }
    }
    box(-0.18, 0.18, 2.3, 2.72, -0.22, 0.16, iron, finish.metal);
    box(-0.193, 0.193, 2.716, 2.747, -0.39, -0.18, iron, finish.metal);
    for (const x of [-0.165, 0.165])
      box(x - 0.014, x + 0.014, 2.318, 2.715, -0.35, -0.22, iron, finish.metal);
    // Amber raised hand inside a deep signal hood.
    box(-0.069, 0.063, 2.415, 2.514, -0.235, -0.219, 0xe36223, finish.illuminated);
    for (const [i, h] of [0.076, 0.114, 0.124, 0.101].entries()) {
      const x = -0.069 + i * 0.035;
      box(x, x + 0.025, 2.512, 2.513 + h, -0.235, -0.219, 0xff7929, finish.illuminated);
    }
    box(0.062, 0.091, 2.459, 2.549, -0.235, -0.219, 0xff7929, finish.illuminated);
  } else if (labels) {
    post(0, 0, 0, 3.01, 0.067, iron, 0.047);
    post(0, 0, 3.285, 3.334, 0.034);
    post(0, 0, 0, 0.27, 0.112);
    const along = frame(batch, [x, z], [x, z + 1]),
      across = frame(batch, [x, z], [x + 1, z]);
    for (const [i, f] of [along, across].entries()) {
      const y = 3.01 + i * 0.324;
      blade(batch, f, y, labels[i]);
    }
    box(-0.16, 0.16, 2.07, 2.94, 0.06, 0.34, 0x222421, finish.metal);
    for (const i of [0, 1, 2]) {
      const y = 2.21 + 0.28 * i;
      box(-0.128, 0.128, y + 0.106, y + 0.14, 0.34, 0.49, iron, finish.metal);
      for (let j = 0; j < 12; j++) {
        const p = (a: number) =>
          at(0.102 * Math.cos(a * 0.524), y + 0.102 * Math.sin(a * 0.524), 0.346);
        batch.quad(p(j), p(j + 1), at(0, y, 0.346), at(0, y, 0.346), i === 0 ? 0x28b474 : 0x41241a);
      }
    }
  } else if (kind === "wirepanel") {
    const n = Math.ceil(radius / 2.2),
      h = 0.97 + 0.22 * rand();
    if (models) climbers(models, at, 0, radius, 0, h);
    const wood = rand() < 0.5 ? 0x897057 : 0x66584a;
    for (let i = 0; i <= n; i++) {
      const u = (radius * i) / n;
      box(u - 0.038, u + 0.038, -0.1, h + 0.08 + rand() * 0.13, -0.04, 0.04, wood, finish.timber);
    }
    for (let j = 1; j <= 7; j++) {
      const y = (h * j) / 7;
      batch.quad(
        at(0, y, 0),
        at(radius, y, 0),
        at(radius, y + 0.012, 0),
        at(0, y + 0.012, 0),
        iron,
      );
    }
    for (let i = 0.16; i < radius; i += 0.17)
      batch.quad(at(i, 0.1, 0), at(i + 0.009, 0.1, 0), at(i + 0.009, h, 0), at(i, h, 0), iron);
  } else if (kind === "allotment") {
    // Work area at the gate, with a trellis along one of the two planting rows.
    const side = rand() < 0.5 ? 1 : -1,
      wood = rand() < 0.5 ? 0x94714d : 0xb49975;
    const d = side * 1.78;
    const h = 1.32 + rand() * 0.83;
    if (rand() < 0.74) {
      if (models) climbers(models, at, -2.55, -0.19, d, h, true);
      for (const u of [-2.42, -1.37, -0.32])
        box(u - 0.035, u + 0.035, -0.04, h, d - 0.034, d + 0.034, wood, finish.timber);
      for (let y = 0.55; y < h; y += 0.26)
        box(-2.55, -0.19, y, y + 0.042, d - 0.024, d + 0.024, wood, finish.timber);
    }
    if (rand() < 0.47) {
      post(-2.43, -side * 1.52, 0, 0.85, 0.32, rand() < 0.6 ? 0x29493c : 0x41688a);
      for (const y of [0.19, 0.68, 0.85]) post(-2.43, -side * 1.52, y, y + 0.035, 0.335, iron);
    }
    for (const v of [-0.68, 0.68])
      box(2.94, 3.06, 0, 1.37, v - 0.052, v + 0.052, wood, finish.timber);
    box(2.94, 3.08, 1.12, 1.35, 0.55, 0.83, 0xe7d9b7);
  } else if (kind === "stockade") {
    for (const u of [-1, 1])
      box(u - 0.055, u + 0.055, -0.06, 1.84, -0.07, 0.07, 0x716154, finish.timber);
    for (const y of [0.28, 1.44]) box(-1, 1, y, y + 0.09, -0.07, 0, 0x746250, finish.timber);
    for (let i = 0; i < 14; i++) {
      const u = -1 + i / 7;
      box(
        u,
        u + 0.135,
        0.045,
        1.7 + 0.04 * rand(),
        0,
        0.05,
        [0x97816e, 0x87786d, 0x927b66][Math.floor(rand() * 3)],
        finish.timber,
      );
    }
  } else if (kind === "fence") {
    post(0, 0, 0, 1.13, 0.047);
    for (const y of [0.27, 0.93]) box(0, radius, y, y + 0.046, -0.022, 0.022, iron, finish.metal);
    for (let i = 1; i < 18; i++)
      box(
        (radius * i) / 18 - 0.013,
        (radius * i) / 18 + 0.013,
        0.12,
        1.05,
        -0.013,
        0.013,
        iron,
        finish.metal,
      );
  } else if (kind === "boat" && waterLevel !== undefined) {
    const y = waterLevel - grade(x, z);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const side = (k: number, h: number) =>
          at(
            k * 0.5 - 3,
            y + h,
            sign * (0.9 - 0.015 * k) * Math.sin(0.38 + k * 0.224) * (1 + h * 0.32),
          );
        batch.quad(side(i, -0.14), side(i + 1, -0.14), side(i + 1, 0.55), side(i, 0.55), 0xe1ded1);
        batch.quad(
          side(i, 0.55),
          side(i + 1, 0.55),
          at((i + 1) * 0.5 - 3, y + 0.55, 0),
          at(i * 0.5 - 3, y + 0.55, 0),
          0xb4afa1,
        );
      }
    }
    post(0, 0, y + 0.55, y + 8, 0.049, 0xc1beb3, 0.023);
    box(-2.3, 0, y + 1.42, y + 1.64, -0.113, 0.113, 0x243855);
  }
}
