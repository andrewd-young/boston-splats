import { frame, finish } from "../../render/geometry.ts";
import { seed } from "../../generation/geography.ts";
import type { FrontageBuilder, Landmark } from "../../generation/neighborhood.ts";

const silver = 0xced1c9,
  bronze = 0x63423a,
  dark = 0x343c41;

// The survey splits long wings into tile-sized runs. Anchor floors and the
// alternating courses to the building so they continue around the arcs.
export const westVillage: FrontageBuilder = (batch, w, near) => {
  const { box, face, room, length } = frame(batch, w.a, w.b, true);
  const { top, base, id } = w;
  if (top < 5) {
    face(0, length, base, top, 0, 0x935d48, finish.bandedBrick);
    for (let u = 2; u < length; u += 4)
      box(u - 0.35, u + 0.35, top - 0.54, top - 0.42, 0, 0.1, 0xffe5b2, finish.illuminated);
    return;
  }
  const ashlar = id === "NW87905235" || id === "NW87905237";
  const skin = ashlar ? finish.stone : finish.bandedBrick;
  const clay = ashlar ? 0xd1ba98 : 0xcd8969;
  const tint = ashlar ? dark : silver;
  const key = seed(id + w.a.join(","));
  const head = top - 1.6;
  const count = Math.max(1, Math.round(head / 3.6)),
    rise = head / count;
  const bays = Math.max(1, Math.round(length / 3.65)),
    pitch = length / bays;
  face(0, length, base - 0.04, top, -0.26, clay, skin);
  box(0, length, head, top, -0.27, 0.04, ashlar ? dark : bronze, finish.metal);
  box(0, length, top - 0.13, top + 0.04, 0.045, 0.26, dark, finish.metal);
  if (near)
    for (let j = 1; j <= 9; j++)
      face(0, length, head + 0.14 * j, head + 0.14 * j + 0.036, 0.052, dark, finish.metal);
  if (length < 1.95 || base >= head) {
    face(0, length, base, Math.max(base, head), 0, clay, skin);
    return;
  }
  for (let i = 0; i < bays; i++) {
    const a = i * pitch,
      b = a + pitch,
      m = (a + b) / 2;
    const lobby = w.entry && i === Math.floor(bays / 2);
    const tower =
      w.entry ||
      (id === "NW29621703" && Math.max(w.a[0], w.b[0]) < 864 && Math.max(w.a[1], w.b[1]) > -1696);
    const corner = !ashlar && pitch > 3.1 && key % 4 === 1 && i === 0;
    for (let j = 0; j < count; j++) {
      const y = Math.max(base, j * rise),
        h = (j + 1) * rise;
      if (h - y < 0.1) continue;
      const door = lobby && !j;
      const wide = tower || corner || (!j && w.street);
      const inset = wide ? 0.09 : Math.max(0.32, (pitch - 1.83) / 2);
      const l = a + inset,
        r = b - inset;
      const sill = y + (door ? 0 : wide ? 0.32 : 0.88),
        lintel = h - (wide ? 0.15 : 0.73);
      if (lintel <= sill) {
        face(a, b, y, h, 0, clay, skin);
        continue;
      }
      const pier = tower ? dark : clay,
        kind = tower ? finish.metal : skin;
      box(a, l, y, h, -0.25, 0, pier, kind);
      box(r, b, y, h, -0.25, 0, pier, kind);
      if (!door) box(l, r, y, sill, -0.25, 0, !j ? dark : pier, !j ? finish.granite : kind);
      box(l, r, lintel, h, -0.25, 0, pier, kind);
      room(l, r, sill, lintel, -0.205, 0x526b77, key + j * 37 + i);
      const edge = wide ? 0.056 : 0.105;
      for (const u of [l, r - edge, m - 0.026])
        face(
          u,
          u + (u > l && u < r - edge ? 0.052 : edge),
          sill,
          lintel,
          -0.14,
          tint,
          finish.metal,
        );
      for (const v of [sill, lintel - 0.07, door ? 2.45 : sill + 0.56])
        face(l, r, v, v + 0.064, -0.12, tint, finish.metal);
      if (near && wide)
        for (const u of [l + (r - l) * 0.24, r - (r - l) * 0.24])
          face(u - 0.019, u + 0.019, sill, lintel, -0.115, tint, finish.metal);
      if (door) box(l - 0.38, r + 0.38, 3.06, 3.22, -0.11, 2.2, dark, finish.metal);
      else if (tower || (corner && j % 2 === 1))
        box(a, b, lintel - 0.04, lintel + 0.044, -0.1, 0.48, silver, finish.metal);
      else if (near)
        box(l - 0.06, r + 0.06, sill - 0.085, sill, -0.17, 0.072, tint, finish.granite);
    }
  }
};

// Elevated links between G and H. Keep both ends embedded in the wings.
export const links: Landmark = {
  id: "village-links",
  name: "West Village links",
  anchor: [730, -1622],
  sites: [
    { kind: "bench", x: 848, z: -1719, angle: 0.18, radius: 0 },
    { kind: "bench", x: 847, z: -1714, angle: 0.18, radius: 0 },
    { kind: "bench", x: 799, z: -1695, angle: -0.12, radius: 0 },
    { kind: "border", x: 847, z: -1701, angle: 0.92, radius: 3.2 },
    { kind: "rack", x: 846, z: -1693, angle: 1.25, radius: 0 },
  ],
  asset(batch) {
    const { box, face, length } = frame(batch, [719, -1628], [745, -1620]);
    for (const y of [7.2, 14.4]) {
      box(0, length, y, y + 0.38, -1.75, 1.75, dark, finish.metal);
      box(0, length, y + 3.18, y + 3.42, -1.8, 1.8, dark, finish.metal);
      for (const side of [-1, 1]) {
        face(0, length, y + 0.38, y + 3.18, side * 1.64, 0x56727b, finish.glass);
        for (let x = 0; x < length; x += 1.55)
          face(x, x + 0.067, y + 0.38, y + 3.18, side * 1.68, dark, finish.metal);
      }
    }
  },
};
