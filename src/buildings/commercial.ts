import { type Batch, finish, type frame } from "../render/geometry.ts";
import { panelUV, retailPrint, printUV } from "../render/signs.ts";
import type { Wall } from "../generation/geography.ts";

const metal = 0x262528,
  brass = 0xb28b58;
const tiles = [0xc64549, 0xe0ab45, 0x447984, 0xb45389, 0x689742, 0xe4ddad];
type Face = ReturnType<typeof frame>;

export function cafeWindow(
  { box }: Face,
  a: number,
  c: number,
  bar: number,
  casing: number,
  pastries = false,
) {
  const x = (a + c) / 2;
  if (pastries && c - a > 2.1 && bar > 2.14) {
    const left = a + 0.14,
      right = x - 0.07;
    box(a, c, 0.36, 0.86, -0.63, -0.18, 0xa26c46, finish.wood);
    box(a, c, 0.86, 0.92, -0.64, -0.15, 0xdcc9ad, finish.granite);
    for (const y of [0.93, 1.12, 1.31]) {
      box(left, right, y, y + 0.024, -0.58, -0.19, metal, finish.metal);
      for (let i = 0; i < 6; i++) {
        const u = left + ((i + 0.5) * (right - left)) / 6;
        box(u - 0.067, u + 0.067, y + 0.024, y + 0.083, -0.43, -0.26, 0xbd7434, finish.display);
        box(
          u - 0.063,
          u + 0.063,
          y + 0.08,
          y + 0.1,
          -0.42,
          -0.27,
          [0x723a26, 0xe9b98a, 0xf7d9c7][i % 3],
          finish.display,
        );
      }
    }
    for (const u of [left, right])
      box(u - 0.016, u + 0.016, 0.92, 1.52, -0.23, -0.19, brass, finish.metal);
    box(left, right, 1.5, 1.54, -0.6, -0.18, metal, finish.metal);
    for (const u of [x + 0.23, x + 0.37, x + 0.51]) {
      box(u - 0.05, u + 0.05, 0.92, 1.17, -0.34, -0.24, 0xfff2d6, finish.display);
      box(u - 0.052, u + 0.052, 0.98, 1.04, -0.342, -0.238, 0xef7623, finish.display);
      for (let j = 0; j < 5; j++)
        box(
          u - 0.055,
          u + 0.055,
          1.17 + j * 0.018,
          1.18 + j * 0.018,
          -0.345,
          -0.235,
          0xffffff,
          finish.display,
        );
    }
    for (const u of [a + (c - a) * 0.24, c - (c - a) * 0.24]) pendant(u);
    return;
  }
  function pendant(x: number) {
    box(x - 0.014, x + 0.014, bar - 0.45, bar, -0.29, -0.26, metal);
    box(x - 0.14, x + 0.14, bar - 0.56, bar - 0.43, -0.4, -0.14, brass, finish.metal);
    box(x - 0.116, x + 0.116, bar - 0.61, bar - 0.56, -0.37, -0.17, 0xffcf84, finish.display);
  }
  pendant(x);
  box(a + 0.07, c, 0.7, 0.79, -0.5, -0.105, 0x9f6842, finish.wood);
  box(a + 0.07, c, 0.79, 1.08, -0.51, -0.39, casing, finish.wood);
  for (const u of [x - 0.16, x + 0.16])
    box(u - 0.045, u + 0.045, 0.79, 0.92, -0.25, -0.16, 0xeee3c9, finish.display);
}

// Shops share a structural opening, but have their own entrance, sill,
// transom, signboard and display. Tall marquees occupy a full low-rise wall.
export function commercial(
  b: Batch,
  f: Face,
  seed: number,
  h: number,
  w: Wall,
  near: boolean,
  panes?: Batch,
) {
  const { box, face, at, length } = f;
  const { top, store, panel } = w,
    banner = w.style?.banner;
  const marquee = store?.form === "marquee";
  const signs = store?.neighbor === undefined ? [panel] : [panel, store.neighbor];
  const width = length / signs.length;
  const vacant = store?.form === "vacant";
  const office = store?.form === "office";
  const surveyed = store?.paint !== undefined || office || vacant;
  const head = surveyed
    ? Math.min(h - 0.45, 3.6, h * 0.83)
    : marquee
      ? 3.12
      : Math.min(3.75, h * (0.69 + (seed % 4) * 0.032));
  const cap = marquee ? top : h;
  const accent = [0x303b3c, 0x562e30, 0x313037, 0x485443, 0x654737][seed % 5];
  const tiled = store?.form === "tiles",
    cafe = store?.form === "cafe" || (!store && w.shop?.format !== "counter" && seed % 5 === 0);
  const bar = Math.min(
    head - 0.09,
    Math.max(2.07, head - (tiled ? 0.69 : 0.38 + 0.1 * (seed % 3))),
  );
  let paint = accent,
    pier = seed % 3 ? 0x967b68 : metal,
    sill = 0.16 + 0.12 * (seed % 4);
  if (vacant) {
    paint = 0x283936;
    pier = 0x885140;
    sill = 0.82;
  } else if (office) {
    paint = 0x3c4142;
    pier = store?.paint ?? paint;
    sill = 0.38;
  } else if (marquee) {
    paint = 0x4b4140;
    pier = 0x924e37;
    sill = 0.69;
  } else if (tiled) {
    pier = 0xc7b497;
    sill = 0.45;
  } else if (store?.form === "cafe") paint = 0x642e2f;
  else if (store?.form === "blade") paint = 0x302e36;
  const casing = store?.paint ?? paint;
  box(0, length, head, cap, -0.25, 0.23, casing, finish.metal);
  box(0, length, cap - 0.12, cap + 0.02, -0.04, 0.38, metal, finish.metal);
  const canopy = w.style?.concreteCanopy;
  if (canopy) {
    box(0, length, cap - 0.76, cap + 0.06, -0.1, canopy, casing, finish.concrete);
    box(0, length, cap - 0.83, cap - 0.76, 0.25, canopy - 0.08, 0x939591, finish.concrete);
    if (near)
      for (let x = 1; x < length; x += 2.4)
        box(x - 0.12, x + 0.12, cap - 0.86, cap - 0.83, 0.62, 0.85, 0xfff1c9, finish.illuminated);
  }
  if (marquee) {
    if (near)
      for (let x = 0.06; x < length; x += 0.135)
        face(x, x + 0.035, head, cap - 0.12, 0.246, 0x282123);
    box(0, length, head - 0.09, head + 0.36, -0.1, 0.69, metal, finish.metal);
  }
  if (store?.form === "tiles") horn(b, f, h);
  if (store?.billboard !== undefined) {
    const bottom = top + 0.62,
      high = bottom + length * 0.4;
    for (const u of [length * 0.16, length * 0.84]) {
      box(u - 0.08, u + 0.08, top, high, -0.6, -0.45, metal);
      b.quad(
        at(u, top, -2.4),
        at(u, top + 0.15, -2.4),
        at(u, high, -0.5),
        at(u, high - 0.15, -0.5),
        metal,
      );
    }
    box(0.06, length - 0.06, bottom, high, -0.46, -0.16, 0xd3d0c6, finish.metal);
    face(0.2, length - 0.2, bottom + 0.13, high - 0.13, -0.14, 0xffffff, 14);
    printUV(b, store.billboard);
  }
  signs.forEach((id, index) => {
    const l = index * width,
      r = l + width,
      m = (l + r) / 2;
    const n = Math.max(2, Math.round((width - 0.42) / (1.15 + 0.17 * (seed % 3))));
    const pitch = (width - 0.42) / n,
      door = (seed + index) % 3 === 0 ? Math.floor(n / 2) : seed % 2 ? n - 1 : 0;
    for (const x of [l, r - 0.21])
      box(x, x + 0.21, 0, head, -0.52, 0.34, pier, marquee ? finish.redBrick : finish.litStone);
    if (id !== undefined) {
      const bottom = canopy
        ? cap - 0.66
        : surveyed
          ? head + 0.07
          : marquee
            ? head + 1.03
            : head + 0.09;
      const high = Math.min(
        cap - (marquee ? 0.35 : 0.14),
        bottom + (surveyed ? 0.56 : marquee ? 1.54 : 1.15),
      );
      const half = Math.min(
        width * 0.44,
        surveyed
          ? (high - bottom) * (store?.signAspect ?? 9) * 0.5
          : marquee
            ? 2.65
            : cafe || w.shop?.format === "counter"
              ? (high - bottom) * 3.2
              : 5.5,
      );
      const projection = canopy ?? 0.21;
      box(
        m - half - 0.06,
        m + half + 0.06,
        bottom - 0.06,
        high + 0.06,
        projection,
        projection + 0.16,
        metal,
        finish.metal,
      );
      face(m - half, m + half, bottom, high, projection + 0.17, 0xffffff, 14);
      panelUV(b, id);
      if (near && store?.form === "cafe") cafeBlade(b, f, id, l + 0.11, head - 0.68);
      if (store?.form === "blade") {
        box(l, l + 0.15, head - 0.39, cap - 0.05, 0.14, 1.62, metal, finish.metal);
        for (const side of [-1, 1]) {
          const p = (d: number, y: number) => at(l + 0.075 + 0.082 * side, y, d);
          const a = side > 0 ? 0.34 : 1.58,
            c = 1.92 - a;
          b.quad(
            p(a, head - 0.22),
            p(c, head - 0.22),
            p(c, cap - 0.17),
            p(a, cap - 0.17),
            0xffffff,
            14,
          );
          panelUV(b, id);
        }
        face(l + 0.2, r - 0.2, cap - 0.105, cap - 0.01, 0.4, 0x985bba, finish.display);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = l + 0.21 + pitch * i,
        c = a + pitch,
        x = (a + c) / 2,
        entry = i === door;
      const depth = entry && near ? -0.46 : 0.045;
      box(a, a + 0.065, 0, head, -0.52, 0.15, metal, finish.metal);
      box(a + 0.065, c, bar - 0.038, bar + 0.04, -0.52, 0.15, metal, finish.metal);
      if (tiled) {
        face(a, c, bar, head, 0, metal);
        for (let k = 0; k < 5; k++)
          for (let j = 0; j < 2; j++)
            face(
              a + 0.07 + ((pitch - 0.07) * k) / 5,
              a + 0.045 + ((pitch - 0.07) * (k + 1)) / 5,
              bar + 0.05 + j * 0.32,
              bar + 0.34 + j * 0.32,
              0.06,
              tiles[(i * 7 + k * 5 + j * 2) % tiles.length],
              finish.display,
            );
      } else face(a, c, bar, head, 0.02, 0x3e443e, finish.glass);
      if (vacant) {
        // Opaque backing behind the existing transom and recessed mullions.
        box(a, c, 0, sill, -0.32, 0.14, 0xaaa59a, finish.concrete);
        face(a + 0.06, c, sill, bar, 0.035, 0x859589, finish.paintedWood);
        box(a, c, sill - 0.06, sill, -0.1, 0.17, casing, finish.metal);
        continue;
      }
      if (entry) {
        if (canopy && id !== undefined)
          for (const u of [a, c - 0.09])
            box(u, u + 0.09, 0, bar, -0.47, 0.18, 0x224484, finish.enamel);
        box(a, c, 0, 0.06, -0.5, 0.14, 0x988d7d, finish.granite);
        face(a, c, 0.06, bar, depth, 0x232520, finish.glass);
        for (const u of [a + 0.09, c - 0.11])
          box(u, u + 0.05, 0, bar, depth, depth + 0.06, metal, finish.metal);
        box(c - 0.24, c - 0.205, 0.83, 1.47, depth, depth + 0.11, brass, finish.metal);
        continue;
      }
      box(a, c, 0, sill, -0.54, 0.14, pier, marquee ? finish.redBrick : finish.litStone);
      box(a, c, sill, sill + 0.06, -0.53, 0.19, metal, finish.metal);
      if (office) {
        f.room(a + 0.065, c, sill + 0.06, bar, depth, 0x74858a, seed + i, "office");
        if (near)
          box(a + 0.065, c, bar - 0.28, bar, depth + 0.01, depth + 0.04, 0xc2c0b1, finish.canvas);
        continue;
      }
      if (!near || !panes) {
        face(a, c, sill + 0.06, bar, depth, 0x364143, finish.glass);
        continue;
      }
      face(a, c, sill, bar, -0.54, 0x292221);
      panes.quad(
        at(a, sill, depth),
        at(c, sill, depth),
        at(c, bar, depth),
        at(a, bar, depth),
        0xffffff,
      );
      const food = cafe || marquee || store?.form === "diner" || store?.form === "blade";
      if ((!surveyed && (i + seed) % 3 === 1) || (marquee && i === 0)) {
        const hw = Math.min(0.37, pitch * 0.34);
        face(x - hw, x + hw, sill + 0.23, sill + 1.15, -0.1, 0xffffff, 14);
        printUV(b, food ? 3 : tiled ? 2 : retailPrint(seed + i));
      } else if (food) {
        cafeWindow(f, a, c, bar, casing);
      } else {
        for (let y = sill + 0.18; y < bar - 0.43; y += 0.54) {
          box(a, c, y, y + 0.055, -0.52, -0.18, 0x805a38, finish.wood);
          for (let j = 0; j < 6; j++) {
            const u = a + 0.12 + (j * (pitch - 0.2)) / 6;
            box(
              u,
              u + 0.108,
              y + 0.055,
              y + 0.23 + 0.048 * ((j + i) % 4),
              -0.48,
              -0.26,
              tiles[(j + seed + i) % 6],
              finish.display,
            );
          }
        }
      }
    }
    if ((cafe || store?.awning) && head > 2.65) {
      b.quad(
        at(l, head, 0.2),
        at(r, head, 0.2),
        at(r, head - 0.42, 1.27),
        at(l, head - 0.42, 1.27),
        casing,
        finish.canvas,
      );
      face(l, r, head - 0.56, head - 0.42, 1.27, casing, finish.canvas);
      face(l, r, head - 0.57, head - 0.54, 1.28, 0xe2ceb2);
    }
  });
  if (store && store.form !== "diner" && store.form !== "cafe") return;

  if (banner === undefined || top < h + 5 || length < 6) return;
  const x = 0.47,
    y = h + 1.2;
  for (const v of [y, y + 3.7])
    box(x - 0.046, x + 0.046, v, v + 0.065, 0, 1.36, metal, finish.metal);
  for (const side of [-1, 1]) {
    const p = (d: number, h: number) => at(x + 0.014 * side, h, d);
    const a = side > 0 ? 1.28 : 0.25,
      c = 1.53 - a;
    b.quad(p(a, y), p(c, y), p(c, y + 3.7), p(a, y + 3.7), 0xffffff, 14);
    panelUV(b, banner, true);
  }
}

// Bent brass sign over the coloured transom. Sweep the tube around the
// bow and flare the bell out towards the street.
function horn(b: Batch, f: Face, h: number) {
  const { length, at, box } = f,
    m = length / 2;
  const path = [
    [0.05, 2.54, 0.06],
    [0.38, 2.56, 0.07],
    [0.48, 2.41, 0.078],
    [-0.17, 0.46, 0.14],
    [-0.34, 0.33, 0.15],
    [-0.56, 0.34, 0.16],
    [-0.69, 0.5, 0.16],
    [-0.68, 0.77, 0.18],
    [-0.59, 1.1, 0.36],
  ];
  const rings = path.map(([u, y, r], i) => {
    const [x1, y1] = path[Math.max(0, i - 1)],
      [x2, y2] = path[Math.min(path.length - 1, i + 1)];
    const angle = Math.atan2(y2 - y1, x2 - x1);
    return Array.from({ length: 10 }, (_, j) => {
      const t = (j * Math.PI) / 5,
        d = r * Math.cos(t);
      return at(m + u - d * Math.sin(angle), h + y + d * Math.cos(angle), 0.52 + r * Math.sin(t));
    });
  });
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < 10; j++) {
      const k = (j + 1) % 10;
      b.quad(rings[i - 1][j], rings[i][j], rings[i][k], rings[i - 1][k], 0xd4ad58, finish.metal);
    }
  for (let j = 0; j < 8; j++) {
    const y = 0.65 + j * 0.19,
      u = m - 0.12 + j * 0.063;
    box(u - 0.07, u + 0.07, h + y, h + y + 0.071, 0.55, 0.69, 0xecd18d, finish.metal);
  }
  for (const x of [m - 0.23, m + 0.39])
    box(x - 0.04, x + 0.04, h + (x < m ? 0.43 : 2.14), h + (x < m ? 0.51 : 2.22), 0, 0.52, metal);
}

export function cafeBlade(b: Batch, f: Face, id: number, u: number, y: number) {
  f.box(u - 0.045, u + 0.045, y + 0.16, y + 0.21, 0, 1.38, metal, finish.metal);
  f.box(u - 0.07, u + 0.07, y - 0.14, y + 0.16, 0.31, 1.38, metal, finish.metal);
  for (const sign of [-1, 1]) {
    const p = (d: number, h: number) => f.at(u + 0.074 * sign, y + h, 0.845 - sign * d);
    b.quad(p(-0.51, -0.105), p(0.51, -0.105), p(0.51, 0.115), p(-0.51, 0.115), 0xffffff, 14);
    panelUV(b, id);
  }
}
