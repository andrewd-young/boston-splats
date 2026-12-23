import type { Landmark } from "../../generation/neighborhood.ts";
import type { Point } from "../../generation/geography.ts";
import { type Batch, finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

const granite = 0xcac2b6,
  dark = 0x49423d,
  metal = 0x473933;
const center: Point = [288, -1630];
const monuments: Point[] = [
  [307, -1638],
  [283, -1611],
  [269, -1631],
];
const axes = monuments.map(([x, z]) => {
  const angle = Math.atan2(center[1] - z, center[0] - x);
  return { x, z, c: Math.cos(angle), s: Math.sin(angle) };
});
const setback = (u: number) => -4.35 + 0.048 * u * u;
type Wall = ReturnType<typeof frame>;

// Horizontal sections of the bronze casting. Each row gives height, lateral
// and forward offsets and the two radii, in metres above the stepped base.
function victory(b: Batch, { at, box }: Wall) {
  function cast(rows: number[][], folds = false) {
    function vertex([y, u, d, w, r]: number[], i: number) {
      const t = (i * Math.PI) / 12;
      const pleat = folds ? 1 + 0.12 * Math.sin(9 * t + y) : 1;
      return at(u + w * Math.cos(t) * pleat, y, d + r * Math.sin(t) * pleat);
    }
    for (let j = 1; j < rows.length; j++)
      for (let i = 0; i < 24; i++) {
        const l = rows[j - 1],
          h = rows[j];
        b.quad(vertex(l, i), vertex(h, i), vertex(h, i + 1), vertex(l, i + 1), dark, finish.metal);
      }
  }
  box(-0.8, 0.8, 0.76, 1.77, -0.78, 0.78, granite, finish.granite);
  box(-0.75, 0.75, 1.77, 1.91, -0.69, 0.69, dark, finish.metal);
  cast(
    [
      [1.9, 0, 0, 0.56, 0.4],
      [2.21, 0, 0.04, 0.51, 0.34],
      [3.3, 0.05, 0, 0.37, 0.26],
      [3.77, 0, 0.02, 0.34, 0.27],
      [4.22, 0, 0.04, 0.48, 0.31],
      [4.39, 0, 0, 0.47, 0.23],
      [4.5, 0, 0, 0.14, 0.13],
    ],
    true,
  );
  cast([
    [4.39, 0, 0, 0.14, 0.13],
    [4.56, 0, 0.05, 0.13, 0.14],
    [4.64, 0, 0.11, 0.15, 0.18],
    [4.88, 0, 0.05, 0.22, 0.24],
    [5.02, 0, 0, 0.19, 0.22],
    [5.12, 0, 0, 0.01, 0.01],
  ]);
  for (const side of [-1, 1]) {
    cast(
      [
        [3.69, side * 0.43, 0.37, 0.1, 0.1],
        [3.78, side * 0.54, 0.21, 0.15, 0.18],
        [4.19, side * 0.46, 0, 0.16, 0.18],
        [4.39, side * 0.36, 0, 0.13, 0.15],
      ],
      true,
    );
    cast([
      [3.6, side * 0.3, 0.49, 0.09, 0.08],
      [3.73, side * 0.44, 0.42, 0.21, 0.11],
      [3.83, side * 0.56, 0.2, 0.1, 0.11],
    ]);
    // Overlapping flights of feathers sweep back behind the shoulders.
    for (let i = 0; i < 13; i++) {
      const t = i / 12,
        tip = side * (0.82 + Math.sin(t * 2.48) * 0.78);
      cast([
        [3.65 + t * 0.52, side * 0.29, -0.17, 0.16, 0.11],
        [3.69 + t * 0.92, side * 0.65, -0.23, 0.25, 0.13],
        [3.81 + t * 1.45, tip * 0.93, -0.33, 0.21, 0.105],
        [3.88 + t * 1.73, tip, -0.46, 0.012, 0.024],
      ]);
    }
  }
  box(-1.05, 1.05, 3.67, 3.74, 0.46, 0.54, 0x71604d, finish.metal);
}

function plaza(b: Batch, f: Wall, index: number) {
  const { box, face, at } = f;
  const large = index === 0,
    half = large ? 8 : 3.6;
  box(-half, half, -0.09, 0.06, large ? -4.65 : -1.5, 4.6, 0x998f80, finish.granite);
  for (const side of [-1, 1]) {
    const u = side * (half - 0.4);
    for (const d of [1.1, 3.38])
      box(u - 0.21, u + 0.21, 0.06, 0.46, d - 0.13, d + 0.13, granite, finish.granite);
    box(u - 0.38, u + 0.38, 0.46, 0.6, 0.65, 3.86, granite, finish.granite);
  }
  if (!large) {
    const n = index === 1 ? 3 : 2;
    box(-1.65, 1.65, 0, 0.32, -0.67, 0.57, granite, finish.granite);
    for (let j = 0; j < n; j++) {
      const u = (j - (n - 1) / 2) * 0.95;
      box(u - 0.464, u + 0.464, 0.32, 2.52, -0.42, 0.32, granite, finish.granite);
      for (let i = 0; i < 36; i++) {
        const y = 0.58 + i * 0.048;
        box(u - 0.32, u + 0.32 - 0.12 * Math.sin(i * 33) ** 2, y, y + 0.012, 0.32, 0.325, 0x827568);
      }
    }
    box(-n * 0.49, n * 0.49, 2.52, 2.94, -0.49, 0.4, granite, finish.granite);
    face(-n * 0.47, n * 0.47, 2.55, 2.91, 0.41, 0xffffff, 14);
    panelUV(b, 33 + index);
    const map =
      index === 1
        ? [
            [-0.63, 1],
            [-0.13, 0.84],
            [0.02, 1.3],
            [-0.14, 1.55],
            [0.55, 2.6],
            [0.55, 3.54],
            [0.02, 3.98],
            [-0.31, 3.39],
            [0.24, 3.1],
            [0.3, 2.69],
            [-0.46, 1.52],
          ]
        : [
            [-0.67, 1.38],
            [0.28, 0.85],
            [0.66, 1.34],
            [0.14, 1.81],
            [0.32, 2.46],
            [0.7, 3.35],
            [0.07, 3.79],
            [-0.34, 3.17],
            [-0.15, 2.54],
            [-0.63, 2.15],
            [-0.39, 1.83],
          ];
    b.cap(
      [
        map.map(([u, d]) => {
          const [x, , z] = at(u, 0, d);
          return [x, -z];
        }),
      ],
      0.068,
      0x534f48,
      finish.granite,
    );
    return;
  }
  for (let i = 0; i < 4; i++)
    box(
      -7 + i * 0.34,
      7 - i * 0.34,
      0.06 + i * 0.18,
      0.24 + i * 0.18,
      -4.56,
      2.55 - i * 0.4,
      granite,
      finish.granite,
    );
  for (let i = -8; i < 8; i++) {
    const p = (u: number): Point => {
      const [x, , z] = at(u, 0, setback(u));
      return [x, -z];
    };
    const panel = frame(b, p(i), p(i + 1)),
      w = panel.length;
    panel.box(0, w, -0.08, 4.25, -0.55, 0, granite, finish.granite);
    panel.box(0, w, 3.82, 4.31, -0.61, 0.09, 0xe1d9ca, finish.granite);
    for (const u of [w * 0.25, w * 0.75]) {
      panel.box(u - w * 0.225, u + w * 0.225, 1.56, 3.77, 0, 0.064, metal, finish.metal);
      for (let j = 0; j < 38; j++) {
        const y = 1.69 + j * 0.051;
        panel.face(
          u - 0.16,
          u + 0.14 - 0.062 * Math.cos(j * 7) ** 2,
          y,
          y + 0.009,
          0.066,
          0x947860,
        );
      }
    }
  }
  box(-0.55, 0.55, 0.78, 5.75, -4.35, -3.9, granite, finish.granite);
  for (const side of [-1, 1]) {
    const u = side * 7.93;
    box(u - 0.34, u + 0.34, 0, 4.42, -1.73, -0.93, granite, finish.granite);
    box(u - 0.046, u + 0.046, 0, 10, -0.31, -0.21, 0x71695a, finish.metal);
  }
  victory(b, f);
}

export const memorial: Landmark = {
  id: "veterans",
  name: "Veterans Memorial Park",
  anchor: [297, -1634],
  walkways: axes.map(({ x, z, c, s }, i) => {
    const point = (u: number, d: number): Point => [x - s * u + c * d, z + c * u + s * d];
    const half = i ? 3.95 : 8.55,
      back = i ? -1.85 : -5.15;
    return [[point(-half, back), point(half, back), point(half, 5), point(-half, 5)]];
  }),
  support(x, z) {
    for (let i = 0; i < axes.length; i++) {
      const p = axes[i];
      const dx = x - p.x,
        dz = z - p.z;
      if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;
      const u = Math.abs(dz * p.c - dx * p.s),
        d = dx * p.c + dz * p.s,
        half = i ? 3.6 : 8;
      if (!i && u < 8.35 && Math.abs(d - setback(u) + 0.26) < 0.46) return null;
      if (u > half || d > 4.6 || d < (i ? -1.5 : -4.65)) continue;
      if (u > half - 0.8 && d > 0.65 && d < 3.86) return null;
      if (i) return u < 1.65 && Math.abs(d) < 0.67 ? null : 0.06;
      if (u < 0.8 && Math.abs(d) < 0.78) return null;
      for (let j = 3; j >= 0; j--)
        if (u < 7 - j * 0.34 && d < 2.55 - j * 0.4) return 0.24 + j * 0.18;
      return 0.06;
    }
  },
  asset(b) {
    axes.forEach(({ x, z, c, s }, i) => plaza(b, frame(b, [x, z], [x - s, z + c]), i));
  },
};
