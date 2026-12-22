import { arch, shell } from "../../buildings/masonry.ts";
import { contains, xyz, type Lot } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame, type Batch } from "../../render/geometry.ts";

const stone = 0xd6cbb8,
  trim = 0xefe1cb,
  concrete = 0xb5a996;

// Revolve the drum, sheet-metal dome and lantern around the surveyed cap.
function dome(b: Batch, { ring }: Lot) {
  const x = ring.reduce((s, p) => s + p[0], 0) / ring.length,
    z = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const point = (i: number, r: number, y: number) =>
    xyz(x + r * Math.cos((i * Math.PI) / 48), y, z + r * Math.sin((i * Math.PI) / 48));
  function band(y: number, r: number, h: number, w: number, color: number, kind = finish.litStone) {
    for (let i = 0; i < 96; i++)
      b.quad(point(i, r, y), point(i + 1, r, y), point(i + 1, w, h), point(i, w, h), color, kind);
  }
  band(30, 14, 43, 14, stone);
  for (let i = 0; i < 96; i += 4) {
    const a = point(i, 14.15, 0),
      c = point(i + 4, 14.15, 0);
    const f = frame(b, [a[0], -a[2]], [c[0], -c[2]]);
    arch(b, f, f.length / 2, 33, 39, 1.02, stone, trim);
    f.box(-0.31, 0.31, 31.5, 41.8, 0, 0.51, trim, finish.litTrim);
  }
  for (const y of [31.3, 32.1, 41.5, 42.3, 43]) band(y, 14.65, y + 0.45, 14.8, trim);
  for (let j = 0; j < 16; j++) {
    const a = (j * Math.PI) / 32,
      c = ((j + 1) * Math.PI) / 32;
    const r = 14.62 * Math.cos(a),
      w = 14.62 * Math.cos(c);
    const y = 43.4 + 14 * Math.sin(a),
      h = 43.4 + 14 * Math.sin(c);
    band(y, r, h, w, 0x777d78, finish.metal);
    for (let i = 0; i < 96; i += 4)
      b.quad(
        point(i, r + 0.12, y),
        point(i + 0.24, r + 0.12, y),
        point(i + 0.24, w + 0.12, h),
        point(i, w + 0.12, h),
        0xb4b4a7,
        finish.metal,
      );
  }
  band(57, 2.7, 57.7, 2.7, trim);
  band(57.7, 2.2, 61, 2.2, stone);
  band(61, 2.6, 63.6, 0, 0x747871, finish.metal);
}
function church(b: Batch, lot: Lot) {
  if (lot.top > 45) return dome(b, lot);
  shell(b, lot, stone, (f) => {
    const w = f.length,
      h = lot.top;
    for (const y of [1.1, h - 1.4, h - 0.48])
      f.box(-0.09, w + 0.09, y, y + 0.4, 0, 0.42, trim, finish.litTrim);
    if (w < 3.4) return;
    const count = Math.max(1, Math.floor(w / 4.7));
    for (let i = 0; i < count; i++) {
      const u = ((i + 0.5) * w) / count;
      const portal = h < 17 && i === Math.floor(count / 2);
      arch(
        b,
        f,
        u,
        portal ? 0 : 2,
        portal ? 4.8 : 9,
        Math.min(1.52, (w / count) * 0.32),
        stone,
        trim,
        portal,
      );
      if (h > 25) arch(b, f, u, 19, h - 5, 1.3, stone, trim);
    }
  });
}

// Repeated deep concrete frames tie the low wings to the administration tower.
function arcade(b: Batch, { ring, top }: Lot) {
  b.cap([ring], top, 0x746e64);
  ring.forEach((a, i) => {
    const f = frame(b, a, ring[(i + 1) % ring.length]),
      w = f.length;
    const bays = Math.max(1, Math.round(w / 3.6)),
      pitch = w / bays;
    f.face(0, w, -0.2, top, 0, 0x34414a, finish.glass);
    for (let j = 0; j < bays; j++) {
      const u = pitch * j;
      f.box(u - 0.27, u + 0.27, 0, top, -0.1, 1.15, concrete, finish.concrete);
      f.face(u + pitch * 0.5 - 0.06, u + pitch * 0.5 + 0.06, 0, top, 0.08, 0x24292b);
    }
    for (let y = 5.4; y < top - 1; y += 3.65)
      f.box(0, w, y, y + 0.72, 0, 0.54, concrete, finish.concrete);
    f.box(-0.14, w + 0.14, top - 1.18, top, 0, 1.24, stone, finish.concrete);
  });
}
export const sciencePlaza: Landmark = {
  id: "christian-science-plaza",
  name: "Christian Science Plaza",
  anchor: [335, -745],
  replace: ["B014402", "B014399", "B014400", "B014401", "B014392"],
  viewDistance: 660,
  support(x, z) {
    if (
      x >= 232.6 &&
      x <= 379.4 &&
      Math.abs(z + 932.15) <= 0.39 &&
      Math.abs(((x - 231) % 10) - 5) <= 3.4
    )
      return null;
  },
  asset(b, { lots, water }) {
    // Split granite seats leave the root zone and walk-through gaps open.
    const edge = frame(b, [231, -932.15], [381, -932.15]);
    for (let u = 0; u < edge.length; u += 10) {
      edge.box(u + 1.8, u + 8.2, -0.12, 0.29, -0.28, 0.28, 0x857d71, finish.concrete);
      for (const x of [u + 1.6, u + 5])
        edge.box(x, x + 3.38, 0.29, 0.46, -0.39, 0.39, 0xc9c1b1, finish.granite);
    }
    for (const lot of lots) {
      if (lot.id === "B014402") church(b, lot);
      else arcade(b, lot);
    }
    const pool = water.find((p) => contains([p], 335, -745));
    if (!pool) throw new Error("Missing reflecting pool");
    b.cap(pool, 0.065, 0x445b58, finish.pool);
    const rim = pool[0];
    for (let i = 1; i < rim.length; i++) {
      const f = frame(b, rim[i - 1], rim[i]);
      const count = Math.ceil(f.length / 2.2),
        step = f.length / count;
      f.box(0, f.length, -0.12, 0.17, -0.1, 0.5, 0x69625e, finish.granite);
      for (let j = 0; j < count; j++)
        f.box(
          j * step + 0.006,
          (j + 1) * step - 0.006,
          0.17,
          0.25,
          -0.15,
          0.55,
          0xb8afa1,
          finish.granite,
        );
    }
  },
};
